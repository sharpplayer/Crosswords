package com.crosswords;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextImpl;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.core.user.DefaultOAuth2User;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class PuzzleSearchApiTests {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired CrosswordImportService importer;
    @Autowired ObjectMapper mapper;

    @Test
    void jigsawCanBeFilteredInSearch(@TempDir Path directory) throws Exception {
        UUID id = UUID.randomUUID();
        Path file = directory.resolve("jigsaw.json");
        Files.writeString(file, """
                {"id":"%s","slug":"searchable-jigsaw","type":"jigsaw","title":"Searchable Jigsaw",
                 "solution":["ABC","DEF","GHI"],
                 "clues":{"across":{"1":"First","2":"Second","3":"Third"}}}
                """.formatted(id));
        importer.importFile(file);
        jdbc.update("UPDATE crossword_puzzles SET under_test = FALSE WHERE id = ?", id);
        var subscriber = emailSession(account(false));
        mvc.perform(get("/api/puzzles").session(subscriber).param("type", "jigsaw"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].puzzleId").value(id.toString()))
                .andExpect(jsonPath("$.items[0].type").value("jigsaw"));
    }

    @Test
    void draftsArePrivateAndReleaseDecisionsSurviveReimport(@TempDir Path directory) throws Exception {
        UUID id = UUID.randomUUID();
        String title = "Draft " + id;
        Path file = directory.resolve("draft.json");
        String definition = """
                {"id":"%s","slug":"%s","type":"crossword","title":"%s",
                 "grid":[".."],"solution":["AN"],"clues":{"across":{"1":"Test"},"down":{}}}
                """.formatted(id, id, title);
        Files.writeString(file, definition);
        importer.importFile(file);
        var subscriber = emailSession(account(false));
        UUID testerId = account(false);
        jdbc.update("UPDATE accounts SET subscription_ends_at = NULL WHERE id = ?", testerId);
        var tester = emailSession(testerId);
        var admin = emailSession(account(true));
        String url = "/api/puzzles/" + id;
        mvc.perform(get("/api/puzzles").session(subscriber).param("name", title)).andExpect(jsonPath("$.total").value(0));
        mvc.perform(get("/api/puzzles").session(subscriber).param("underTest", "true")).andExpect(status().isForbidden());
        mvc.perform(get("/api/puzzles").session(subscriber).param("releaseStatus", "any")).andExpect(status().isForbidden());
        mvc.perform(get(url).session(subscriber)).andExpect(status().isNotFound());
        mvc.perform(post(url + "/check").session(subscriber).contentType(MediaType.APPLICATION_JSON).content("{\"rows\":[\"AN\"]}"))
                .andExpect(status().isNotFound());
        mvc.perform(get(url + "/like").session(subscriber)).andExpect(status().isNotFound());
        mvc.perform(get("/api/puzzles").session(tester).param("underTest", "true")).andExpect(status().isForbidden());

        var search = mapper.readTree(mvc.perform(get("/api/puzzles").session(admin).param("name", title).param("underTest", "true"))
                .andExpect(jsonPath("$.items[0].released").value(false)).andReturn().getResponse().getContentAsString());
        String csrfHeader = search.path("csrfHeader").asText();
        String csrfToken = search.path("csrfToken").asText();
        String grant = "{\"email\":\"" + testerId + "@example.test\",\"tester\":true}";
        mvc.perform(put("/api/account/tester").session(admin).header(csrfHeader, csrfToken)
                .contentType(MediaType.APPLICATION_JSON).content(grant)).andExpect(status().isNoContent());
        mvc.perform(get("/api/account/me").session(tester)).andExpect(jsonPath("$.tester").value(true));
        mvc.perform(get("/api/puzzles").session(tester).param("name", title)).andExpect(jsonPath("$.total").value(0));
        mvc.perform(get("/api/puzzles").session(tester).param("name", title).param("underTest", "true"))
                .andExpect(jsonPath("$.total").value(1));
        mvc.perform(get(url).session(tester)).andExpect(status().isOk())
                .andExpect(jsonPath("$.underTest").value(true));
        mvc.perform(post(url + "/check").session(tester).contentType(MediaType.APPLICATION_JSON).content("{\"rows\":[\"AN\"]}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.correct").value(true));
        var testerCsrf = mapper.readTree(mvc.perform(get(url + "/like").session(tester))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        mvc.perform(put(url + "/release").session(tester)
                .header(testerCsrf.path("csrfHeader").asText(), testerCsrf.path("csrfToken").asText())
                .contentType(MediaType.APPLICATION_JSON).content("{\"released\":true}")).andExpect(status().isForbidden());

        mvc.perform(put(url + "/release").session(admin).header(csrfHeader, csrfToken)
                .contentType(MediaType.APPLICATION_JSON).content("{\"released\":true}")).andExpect(status().isNoContent());
        Files.writeString(file, definition.replace(title, title + " revised"));
        importer.importFile(file);
        mvc.perform(get("/api/puzzles").session(subscriber).param("name", title))
                .andExpect(jsonPath("$.items[0].title").value(title + " revised"));
        mvc.perform(get("/api/puzzles").session(admin).param("name", title).param("releaseStatus", "any"))
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items[0].released").value(true));
        mvc.perform(get(url).session(subscriber)).andExpect(status().isOk())
                .andExpect(jsonPath("$.underTest").value(false));
        mvc.perform(get(url).session(tester)).andExpect(status().isNotFound());
        mvc.perform(put(url + "/release").session(admin).header(csrfHeader, csrfToken)
                .contentType(MediaType.APPLICATION_JSON).content("{\"released\":false}")).andExpect(status().isNoContent());
        mvc.perform(get("/api/puzzles").session(admin).param("name", title).param("releaseStatus", "any"))
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items[0].released").value(false));
        mvc.perform(get(url).session(subscriber)).andExpect(status().isNotFound());
        mvc.perform(put("/api/account/tester").session(admin).header(csrfHeader, csrfToken)
                .contentType(MediaType.APPLICATION_JSON).content(grant.replace("true", "false"))).andExpect(status().isNoContent());
        mvc.perform(get(url).session(tester)).andExpect(status().isForbidden());
    }

    @Test
    void subscriptionsAreCheckedLiveAndGoogleMustBeVerified() throws Exception {
        UUID id = account(false);
        var session = emailSession(id);
        mvc.perform(get("/api/puzzles")).andExpect(status().isUnauthorized());
        jdbc.update("UPDATE accounts SET subscription_ends_at = NULL WHERE id = ?", id);
        mvc.perform(get("/api/puzzles").session(session)).andExpect(status().isForbidden());
        jdbc.update("UPDATE accounts SET subscription_ends_at = '2000-01-01 00:00:00+00' WHERE id = ?", id);
        mvc.perform(get("/api/puzzles").session(session)).andExpect(status().isForbidden());
        jdbc.update("UPDATE accounts SET subscription_ends_at = '9999-12-31 23:59:59+00', is_admin = TRUE WHERE id = ?", id);
        mvc.perform(get("/api/account/me").session(session)).andExpect(jsonPath("$.subscriber").value(true))
                .andExpect(jsonPath("$.admin").value(true)).andExpect(jsonPath("$.subscriptionEndsAt").isNotEmpty());
        var authorities = List.of(new SimpleGrantedAuthority("ROLE_USER"));
        for (boolean verified : List.of(false, true)) {
            var user = new DefaultOAuth2User(authorities, Map.of("sub", "search-test", "email", id + "@example.test", "email_verified", verified), "sub");
            mvc.perform(get("/api/puzzles").session(session(new OAuth2AuthenticationToken(user, authorities, "google"))))
                    .andExpect(status().is(verified ? 200 : 401));
        }
    }

    @Test
    void searchFiltersSortsPaginatesAndKeepsCountsPrivate() throws Exception {
        UUID user = account(false);
        var session = emailSession(user);
        String name = "Search " + UUID.randomUUID();
        UUID first = puzzle(name + " Alpha", "crossword", "2020-01-01 00:00:00+00");
        UUID second = puzzle(name + " Beta", "story", "2021-01-01 00:00:00+00");
        jdbc.update("INSERT INTO puzzle_likes VALUES (?, ?, CURRENT_TIMESTAMP)", user, first);
        jdbc.update("INSERT INTO puzzle_completions VALUES (?, ?, CURRENT_TIMESTAMP)", first, PuzzleCompletions.accountSolver(user + "@example.test"));
        mvc.perform(get("/api/puzzles").session(session).param("name", name.toUpperCase()).param("size", "1"))
                .andExpect(jsonPath("$.total").value(2)).andExpect(jsonPath("$.items[0].puzzleId").value(second.toString()));
        mvc.perform(get("/api/puzzles").session(session).param("name", name).param("size", "1").param("page", "1"))
                .andExpect(jsonPath("$.items[0].puzzleId").value(first.toString()));
        mvc.perform(get("/api/puzzles").session(session).param("name", name).param("sort", "likes"))
                .andExpect(jsonPath("$.items[0].puzzleId").value(first.toString()))
                .andExpect(jsonPath("$.items[0].likes").doesNotExist()).andExpect(jsonPath("$.items[0].completions").doesNotExist());
        mvc.perform(get("/api/puzzles").session(session).param("name", name).param("completed", "yes"))
                .andExpect(jsonPath("$.total").value(1)).andExpect(jsonPath("$.items[0].completed").value(true));
        mvc.perform(get("/api/puzzles").session(session).param("name", name).param("type", "story").param("completed", "no"))
                .andExpect(jsonPath("$.total").value(1)).andExpect(jsonPath("$.items[0].puzzleId").value(second.toString()));
        mvc.perform(get("/api/puzzles").session(session).param("name", name).param("sort", "incomplete"))
                .andExpect(jsonPath("$.items[0].puzzleId").value(second.toString()));
        mvc.perform(get("/api/puzzles").session(emailSession(account(false))).param("name", name).param("completed", "yes"))
                .andExpect(jsonPath("$.total").value(0));
        jdbc.update("UPDATE accounts SET is_admin = TRUE WHERE id = ?", user);
        UUID draft = puzzle(name + " Draft", "codeword", "2022-01-01 00:00:00+00");
        jdbc.update("UPDATE crossword_puzzles SET under_test = TRUE WHERE id = ?", draft);
        mvc.perform(get("/api/puzzles").session(session).param("name", name).param("releaseStatus", "any"))
                .andExpect(jsonPath("$.total").value(3))
                .andExpect(jsonPath("$.items[0].puzzleId").value(draft.toString()))
                .andExpect(jsonPath("$.items[0].released").value(false))
                .andExpect(jsonPath("$.items[1].released").value(true));
        mvc.perform(get("/api/puzzles").session(session).param("name", name).param("sort", "likes"))
                .andExpect(jsonPath("$.items[0].likes").value(1)).andExpect(jsonPath("$.items[0].completions").value(1))
                .andExpect(jsonPath("$.items[1].likes").value(0));
        mvc.perform(get("/api/puzzles").session(session).param("size", "101")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/puzzles").session(session).param("sort", "invalid")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/puzzles").session(session).param("name", name + "%")).andExpect(jsonPath("$.total").value(0));
    }

    @Test
    void directPuzzlesCanBeSolvedWithoutWeeklyAppearanceAndDoNotExposeSolutions() throws Exception {
        UUID user = account(false);
        var session = emailSession(user);
        UUID puzzle = puzzle("Direct", "crossword", "2020-01-01 00:00:00+00");
        String url = "/api/puzzles/" + puzzle;
        mvc.perform(get(url)).andExpect(status().isUnauthorized());
        mvc.perform(get(url).session(session)).andExpect(status().isOk()).andExpect(jsonPath("$.access").value("FULL"))
                .andExpect(jsonPath("$.solution").doesNotExist()).andExpect(jsonPath("$.puzzleId").value(puzzle.toString()));
        for (int i = 0; i < 2; i++) {
            mvc.perform(post(url + "/check").session(session).contentType(MediaType.APPLICATION_JSON).content("{\"rows\":[\"AN\"]}"))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.correct").value(true)).andExpect(jsonPath("$.completionCount").value(1));
        }
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM puzzle_completions WHERE puzzle_id = ?", Integer.class, puzzle));
        jdbc.update("UPDATE accounts SET subscription_ends_at = NULL WHERE id = ?", user);
        mvc.perform(get(url).session(session)).andExpect(status().isForbidden());
        mvc.perform(post(url + "/check").session(session).contentType(MediaType.APPLICATION_JSON).content("{\"rows\":[\"AN\"]}"))
                .andExpect(status().isForbidden());
    }

    private UUID puzzle(String title, String type, String created) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO crossword_puzzles (id, slug, title, type, definition, source_file, updated_at, created_at, under_test) VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CAST(? AS TIMESTAMP WITH TIME ZONE), FALSE)",
                id, id.toString(), title, type, "{\"grid\":[\"..\"],\"solution\":[\"AN\"],\"clues\":{\"across\":{\"1\":\"Test\"},\"down\":{}}}", id.toString(), created);
        return id;
    }

    private UUID account(boolean admin) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO accounts (id, email, created_at, subscription_ends_at, is_admin) VALUES (?, ?, CURRENT_TIMESTAMP, '9999-12-31 23:59:59+00', ?)", id, id + "@example.test", admin);
        return id;
    }

    private MockHttpSession emailSession(UUID id) {
        return session(UsernamePasswordAuthenticationToken.authenticated(new EmailAccount(id, id + "@example.test"), null,
                List.of(new SimpleGrantedAuthority("ROLE_USER"))));
    }

    private MockHttpSession session(Authentication authentication) {
        var session = new MockHttpSession();
        session.setAttribute(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY, new SecurityContextImpl(authentication));
        return session;
    }
}
