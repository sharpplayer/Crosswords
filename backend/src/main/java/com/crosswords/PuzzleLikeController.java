package com.crosswords;

import java.sql.Timestamp;
import java.time.Clock;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
public class PuzzleLikeController {
    private final JdbcTemplate jdbc;
    private final Clock clock;

    public PuzzleLikeController(JdbcTemplate jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    @GetMapping("/api/puzzles/{puzzleId}/like")
    Map<String, Object> get(@PathVariable UUID puzzleId, Authentication authentication, CsrfToken csrf) {
        UUID account = account(authentication);
        requirePuzzle(puzzleId, account);
        boolean liked = jdbc.queryForObject("SELECT COUNT(*) FROM puzzle_likes WHERE account_id = ? AND puzzle_id = ?",
                Integer.class, account, puzzleId) > 0;
        return Map.of("liked", liked, "csrfToken", csrf.getToken(), "csrfHeader", csrf.getHeaderName());
    }

    @PutMapping("/api/puzzles/{puzzleId}/like")
    Map<String, Boolean> like(@PathVariable UUID puzzleId, Authentication authentication) {
        UUID account = account(authentication);
        requirePuzzle(puzzleId, account);
        jdbc.update("INSERT INTO puzzle_likes (account_id, puzzle_id, created_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING",
                account, puzzleId, Timestamp.from(clock.instant()));
        return Map.of("liked", true);
    }

    @DeleteMapping("/api/puzzles/{puzzleId}/like")
    Map<String, Boolean> unlike(@PathVariable UUID puzzleId, Authentication authentication) {
        UUID account = account(authentication);
        requirePuzzle(puzzleId, account);
        jdbc.update("DELETE FROM puzzle_likes WHERE account_id = ? AND puzzle_id = ?", account, puzzleId);
        return Map.of("liked", false);
    }

    private UUID account(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        }
        if (authentication.getPrincipal() instanceof EmailAccount account) {
            if (jdbc.queryForObject("SELECT COUNT(*) FROM accounts WHERE id = ?", Integer.class, account.id()) == 1) {
                return account.id();
            }
        }
        if (authentication instanceof OAuth2AuthenticationToken oauth
                && "google".equals(oauth.getAuthorizedClientRegistrationId())
                && Boolean.TRUE.equals(oauth.getPrincipal().getAttribute("email_verified"))) {
            String email = oauth.getPrincipal().getAttribute("email");
            if (email != null && !email.isBlank() && email.length() <= 320) {
                email = email.trim().toLowerCase(Locale.ROOT);
                jdbc.update("INSERT INTO accounts (id, email, created_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING",
                        UUID.randomUUID(), email, Timestamp.from(clock.instant()));
                return jdbc.queryForObject("SELECT id FROM accounts WHERE email = ?", UUID.class, email);
            }
        }
        throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
    }

    private void requirePuzzle(UUID puzzleId, UUID accountId) {
        if (jdbc.queryForObject("""
                SELECT COUNT(*) FROM crossword_puzzles WHERE id = ? AND
                (NOT under_test OR EXISTS (SELECT 1 FROM accounts WHERE id = ? AND (is_admin OR is_tester)))
                """, Integer.class, puzzleId, accountId) == 0) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
    }
}
