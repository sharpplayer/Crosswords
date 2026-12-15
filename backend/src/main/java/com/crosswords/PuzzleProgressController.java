package com.crosswords;

import java.sql.Timestamp;
import java.time.Clock;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@RestController
public class PuzzleProgressController {
    private final JdbcTemplate jdbc;
    private final AccountAccess accounts;
    private final ObjectMapper mapper;
    private final Clock clock;

    public PuzzleProgressController(JdbcTemplate jdbc, AccountAccess accounts, ObjectMapper mapper, Clock clock) {
        this.jdbc = jdbc;
        this.accounts = accounts;
        this.mapper = mapper;
        this.clock = clock;
    }

    @GetMapping("/api/puzzles/{puzzleId}/progress")
    Map<String, Object> get(@PathVariable UUID puzzleId, @RequestParam(defaultValue = "direct") String appearance,
            Authentication authentication, CsrfToken csrf) {
        UUID accountId = accounts.requireAccountId(authentication);
        validate(puzzleId, appearance, accountId);
        Progress progress = current(accountId, puzzleId, appearance);
        return Map.of("version", progress.version(), "state", progress.state(),
                "csrfToken", csrf.getToken(), "csrfHeader", csrf.getHeaderName());
    }

    @PutMapping("/api/puzzles/{puzzleId}/progress")
    ResponseEntity<Map<String, Object>> put(@PathVariable UUID puzzleId, @RequestParam(defaultValue = "direct") String appearance,
            @RequestBody SaveRequest request, Authentication authentication) {
        UUID accountId = accounts.requireAccountId(authentication);
        validate(puzzleId, appearance, accountId);
        if (request == null || request.version() < 0 || request.state() == null || !request.state().isObject()
                || request.state().toString().length() > 32768) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
        boolean completed = request.state().path("completed").asBoolean(false);
        String state = completed ? null : request.state().toString();
        int updated;
        if (request.version() == 0) {
            updated = jdbc.update("""
                    INSERT INTO account_puzzle_progress (account_id, puzzle_id, appearance_key, state_json, completed, version, updated_at)
                    VALUES (?, ?, ?, ?, ?, 1, ?) ON CONFLICT DO NOTHING
                    """, accountId, puzzleId, appearance, state, completed, Timestamp.from(clock.instant()));
        } else {
            updated = jdbc.update("""
                    UPDATE account_puzzle_progress SET state_json = ?, completed = ?, version = version + 1, updated_at = ?
                    WHERE account_id = ? AND puzzle_id = ? AND appearance_key = ? AND version = ?
                    """, state, completed, Timestamp.from(clock.instant()), accountId, puzzleId, appearance, request.version());
        }
        Progress progress = current(accountId, puzzleId, appearance);
        if (updated == 0) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("version", progress.version(), "state", progress.state()));
        }
        return ResponseEntity.ok(Map.of("version", progress.version(), "state", progress.state()));
    }

    private Progress current(UUID accountId, UUID puzzleId, String appearance) {
        return jdbc.query("""
                SELECT version, state_json, completed FROM account_puzzle_progress
                WHERE account_id = ? AND puzzle_id = ? AND appearance_key = ?
                """, (rs, row) -> new Progress(rs.getLong("version"), rs.getBoolean("completed")
                        ? mapper.readTree("{\"completed\":true}") : mapper.readTree(rs.getString("state_json"))),
                accountId, puzzleId, appearance).stream().findFirst().orElse(new Progress(0, mapper.createObjectNode()));
    }

    private void validate(UUID puzzleId, String appearance, UUID accountId) {
        if (!appearance.matches("direct|\\d{4}-\\d{2}-\\d{2}")
                || jdbc.queryForObject("""
                    SELECT COUNT(*) FROM crossword_puzzles p JOIN accounts a ON a.id = ?
                    WHERE p.id = ? AND
                    CASE WHEN p.under_test THEN (a.is_admin OR a.is_tester)
                    WHEN ? = 'direct' THEN (a.is_admin OR a.subscription_ends_at > CURRENT_TIMESTAMP)
                    ELSE EXISTS (SELECT 1 FROM weekly_appearances w WHERE w.puzzle_id = p.id AND w.starts_on = CAST(? AS DATE)) END
                    """, Integer.class, accountId, puzzleId, appearance, appearance.equals("direct") ? null : appearance) == 0) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
    }

    record SaveRequest(long version, JsonNode state) {
    }

    record Progress(long version, JsonNode state) {
    }
}
