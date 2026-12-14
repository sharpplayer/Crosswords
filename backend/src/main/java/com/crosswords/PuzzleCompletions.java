package com.crosswords;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.LocalDate;
import java.util.HexFormat;
import java.util.Locale;
import java.util.UUID;
import org.springframework.http.ResponseCookie;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;

final class PuzzleCompletions {
    private final JdbcTemplate jdbc;
    private final Clock clock;

    PuzzleCompletions(JdbcTemplate jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    long record(LocalDate date, Authentication authentication, HttpServletRequest request, HttpServletResponse response) {
        String solver = solver(authentication, request, response);
        UUID puzzle = jdbc.queryForObject("SELECT puzzle_id FROM weekly_appearances WHERE starts_on = ?", UUID.class, date);
        return record(puzzle, solver);
    }

    long record(UUID puzzle, Authentication authentication, HttpServletRequest request, HttpServletResponse response) {
        return record(puzzle, solver(authentication, request, response));
    }

    private long record(UUID puzzle, String solver) {
        jdbc.update("INSERT INTO puzzle_completions (puzzle_id, solver_key, completed_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING",
                puzzle, solver, Timestamp.from(clock.instant()));
        return jdbc.queryForObject("SELECT COUNT(*) FROM puzzle_completions WHERE puzzle_id = ?", Long.class, puzzle);
    }

    private String solver(Authentication authentication, HttpServletRequest request, HttpServletResponse response) {
        String email = null;
        if (authentication != null && authentication.isAuthenticated()) {
            if (authentication.getPrincipal() instanceof EmailAccount account) {
                email = account.email();
            } else if (authentication instanceof OAuth2AuthenticationToken oauth
                    && "google".equals(oauth.getAuthorizedClientRegistrationId())
                    && Boolean.TRUE.equals(oauth.getPrincipal().getAttribute("email_verified"))) {
                email = oauth.getPrincipal().getAttribute("email");
            }
        }
        if (email != null && !email.isBlank()) {
            return accountSolver(email);
        }
        if (request.getCookies() != null) {
            for (Cookie cookie : request.getCookies()) {
                if ("puzzle_solver".equals(cookie.getName())) {
                    try {
                        return "guest:" + UUID.fromString(cookie.getValue());
                    } catch (IllegalArgumentException ignored) {
                        // Replace malformed guest identifiers.
                    }
                }
            }
        }
        UUID guest = UUID.randomUUID();
        response.addHeader("Set-Cookie", ResponseCookie.from("puzzle_solver", guest.toString())
                .httpOnly(true).secure(request.isSecure()).sameSite("Lax").path("/").maxAge(31536000).build().toString());
        return "guest:" + guest;
    }

    static String accountSolver(String email) {
        try {
            byte[] hash = MessageDigest.getInstance("SHA-256").digest(email.trim().toLowerCase(Locale.ROOT).getBytes(StandardCharsets.UTF_8));
            return "account:" + HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException(exception);
        }
    }
}
