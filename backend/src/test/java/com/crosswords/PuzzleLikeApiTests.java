package com.crosswords;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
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
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
class PuzzleLikeApiTests {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired ObjectMapper mapper;

    @Test
    void likesArePrivateAuthenticatedIdempotentAndScopedToAccount() throws Exception {
        UUID puzzle = UUID.randomUUID();
        jdbc.update("INSERT INTO crossword_puzzles (id, type, slug, title, definition, source_file, updated_at, under_test) VALUES (?, 'story', ?, 'Like test', '{}', 'test', CURRENT_TIMESTAMP, FALSE)", puzzle, "like-" + puzzle);
        String url = "/api/puzzles/" + puzzle + "/like";
        MockHttpSession first = emailSession();
        MockHttpSession second = emailSession();
        mvc.perform(get(url)).andExpect(status().isUnauthorized());
        mvc.perform(put(url)).andExpect(status().isForbidden());
        mvc.perform(put(url).session(first)).andExpect(status().isForbidden());
        var state = mapper.readTree(mvc.perform(get(url).session(first))
                .andExpect(status().isOk()).andExpect(jsonPath("$.liked").value(false))
                .andExpect(jsonPath("$.count").doesNotExist()).andReturn().getResponse().getContentAsString());
        String header = state.path("csrfHeader").asText();
        String token = state.path("csrfToken").asText();
        for (int i = 0; i < 2; i++) {
            mvc.perform(put(url).session(first).header(header, token)).andExpect(status().isOk())
                    .andExpect(content().json("{\"liked\":true}"));
        }
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM puzzle_likes WHERE puzzle_id = ?", Integer.class, puzzle));
        mvc.perform(get(url).session(first)).andExpect(jsonPath("$.liked").value(true));
        var other = mapper.readTree(mvc.perform(get(url).session(second))
                .andExpect(jsonPath("$.liked").value(false)).andReturn().getResponse().getContentAsString());
        mvc.perform(put(url).session(second).header(other.path("csrfHeader").asText(), other.path("csrfToken").asText()))
                .andExpect(status().isOk());
        for (int i = 0; i < 2; i++) {
            mvc.perform(delete(url).session(first).header(header, token)).andExpect(status().isOk())
                    .andExpect(content().json("{\"liked\":false}"));
        }
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM puzzle_likes WHERE puzzle_id = ?", Integer.class, puzzle));
        mvc.perform(get(url).session(second)).andExpect(jsonPath("$.liked").value(true));
        mvc.perform(get("/api/puzzles/" + UUID.randomUUID() + "/like").session(first)).andExpect(status().isNotFound());
        jdbc.update("DELETE FROM crossword_puzzles WHERE id = ?", puzzle);
    }

    @Test
    void googleUsesVerifiedEmailAccountAndRejectsUnverifiedEmail() throws Exception {
        UUID puzzle = UUID.randomUUID();
        jdbc.update("INSERT INTO crossword_puzzles (id, type, slug, title, definition, source_file, updated_at, under_test) VALUES (?, 'riddle', ?, 'Like test', '{}', 'test', CURRENT_TIMESTAMP, FALSE)", puzzle, "like-" + puzzle);
        String email = UUID.randomUUID() + "@example.test";
        var authorities = List.of(new SimpleGrantedAuthority("ROLE_USER"));
        for (boolean verified : List.of(false, true)) {
            var user = new DefaultOAuth2User(authorities, Map.of("sub", "google-test", "email", email, "email_verified", verified), "sub");
            var session = session(new OAuth2AuthenticationToken(user, authorities, "google"));
            mvc.perform(get("/api/puzzles/" + puzzle + "/like").session(session))
                    .andExpect(status().is(verified ? 200 : 401));
        }
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM accounts WHERE email = ?", Integer.class, email));
        jdbc.update("DELETE FROM crossword_puzzles WHERE id = ?", puzzle);
    }

    private MockHttpSession emailSession() {
        UUID id = UUID.randomUUID();
        String email = id + "@example.test";
        jdbc.update("INSERT INTO accounts (id, email, created_at) VALUES (?, ?, CURRENT_TIMESTAMP)", id, email);
        return session(UsernamePasswordAuthenticationToken.authenticated(new EmailAccount(id, email), null,
                List.of(new SimpleGrantedAuthority("ROLE_USER"))));
    }

    private MockHttpSession session(Authentication authentication) {
        MockHttpSession session = new MockHttpSession();
        session.setAttribute(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY, new SecurityContextImpl(authentication));
        return session;
    }
}
