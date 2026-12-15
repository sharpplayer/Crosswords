package com.crosswords;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.UUID;
import java.sql.Timestamp;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextImpl;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
class PuzzleProgressApiTests {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired ObjectMapper mapper;

    @Test
    void progressIsPrivateAndStaleWritesRequireExplicitRetry() throws Exception {
        UUID puzzle = UUID.randomUUID();
        jdbc.update("INSERT INTO crossword_puzzles (id, type, slug, title, definition, source_file, updated_at, under_test) VALUES (?, 'riddle', ?, 'Progress test', '{}', 'test', CURRENT_TIMESTAMP, FALSE)", puzzle, "progress-" + puzzle);
        String url = "/api/puzzles/" + puzzle + "/progress";
        MockHttpSession first = emailSession();
        MockHttpSession second = emailSession();
        mvc.perform(get(url)).andExpect(status().isUnauthorized());
        var firstGet = mapper.readTree(mvc.perform(get(url).session(first)).andExpect(status().isOk())
                .andExpect(jsonPath("$.version").value(0)).andReturn().getResponse().getContentAsString());
        String header = firstGet.path("csrfHeader").asText();
        String token = firstGet.path("csrfToken").asText();
        mvc.perform(put(url).session(first).contentType("application/json")
                .content("{\"version\":0,\"state\":{\"answers\":{\"one\":[\"A\"]}}}"))
                .andExpect(status().isForbidden());
        mvc.perform(put(url).session(first).header(header, token).contentType("application/json")
                .content("{\"version\":0,\"state\":{\"answers\":{\"one\":[\"A\"]}}}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.version").value(1));
        mvc.perform(put(url).session(first).header(header, token).contentType("application/json")
                .content("{\"version\":0,\"state\":{\"answers\":{\"one\":[\"B\"]}}}"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.state.answers.one[0]").value("A"));
        mvc.perform(put(url).session(first).header(header, token).contentType("application/json")
                .content("{\"version\":1,\"state\":{\"answers\":{\"one\":[\"B\"]}}}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.version").value(2));
        mvc.perform(put(url).session(first).header(header, token).contentType("application/json")
                .content("{\"version\":2,\"state\":{\"completed\":true,\"answers\":{\"one\":[\"B\"]}}}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.state.completed").value(true))
                .andExpect(jsonPath("$.state.answers").doesNotExist());
        assertNull(jdbc.queryForObject("SELECT state_json FROM account_puzzle_progress WHERE puzzle_id = ?", String.class, puzzle));
        assertEquals(true, jdbc.queryForObject("SELECT completed FROM account_puzzle_progress WHERE puzzle_id = ?", Boolean.class, puzzle));
        mvc.perform(put(url).session(first).header(header, token).contentType("application/json")
                .content("{\"version\":3,\"state\":{\"completed\":false,\"answers\":{\"one\":[\"C\"]}}}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.state.answers.one[0]").value("C"));
        mvc.perform(get(url).session(second)).andExpect(status().isOk()).andExpect(jsonPath("$.version").value(0));
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM account_puzzle_progress WHERE puzzle_id = ?", Integer.class, puzzle));
        jdbc.update("DELETE FROM crossword_puzzles WHERE id = ?", puzzle);
    }

    private MockHttpSession emailSession() {
        UUID id = UUID.randomUUID();
        String email = id + "@example.test";
        jdbc.update("INSERT INTO accounts (id, email, created_at, subscription_ends_at) VALUES (?, ?, CURRENT_TIMESTAMP, ?)",
                id, email, Timestamp.from(Instant.now().plusSeconds(86400)));
        var authentication = UsernamePasswordAuthenticationToken.authenticated(new EmailAccount(id, email), null,
                List.of(new SimpleGrantedAuthority("ROLE_USER")));
        MockHttpSession session = new MockHttpSession();
        session.setAttribute(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY, new SecurityContextImpl(authentication));
        return session;
    }
}

