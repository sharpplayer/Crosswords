package com.crosswords;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AccountAccess {
    private final JdbcTemplate jdbc;
    private final Clock clock;

    public AccountAccess(JdbcTemplate jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    Access find(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            return null;
        }
        UUID id;
        if (authentication.getPrincipal() instanceof EmailAccount account) {
            id = account.id();
        } else if (authentication instanceof OAuth2AuthenticationToken oauth
                && "google".equals(oauth.getAuthorizedClientRegistrationId())
                && Boolean.TRUE.equals(oauth.getPrincipal().getAttribute("email_verified"))) {
            String email = oauth.getPrincipal().getAttribute("email");
            if (email == null || email.isBlank() || email.length() > 320) {
                return null;
            }
            email = email.trim().toLowerCase(Locale.ROOT);
            jdbc.update("INSERT INTO accounts (id, email, created_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING",
                    UUID.randomUUID(), email, Timestamp.from(clock.instant()));
            id = jdbc.queryForObject("SELECT id FROM accounts WHERE email = ?", UUID.class, email);
        } else {
            return null;
        }
        return jdbc.query("SELECT email, subscription_ends_at, subscription_type, is_admin, is_tester FROM accounts WHERE id = ?", (rs, row) -> {
            OffsetDateTime end = rs.getObject("subscription_ends_at", OffsetDateTime.class);
            return new Access(rs.getString("email"), end, rs.getString("subscription_type"), rs.getBoolean("is_admin"), rs.getBoolean("is_tester"),
                    end != null && end.toInstant().isAfter(clock.instant()));
        }, id).stream().findFirst().orElse(null);
    }

    UUID requireAccountId(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        }
        if (authentication.getPrincipal() instanceof EmailAccount account) {
            return account.id();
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

    Access requireLibraryAccount(Authentication authentication) {
        Access account = requireAccount(authentication);
        if (!account.subscriber() && !account.canTest()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "An active subscription or tester access is required.");
        }
        return account;
    }

    void requireAdmin(Authentication authentication) {
        if (!requireAccount(authentication).admin()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
    }

    private Access requireAccount(Authentication authentication) {
        Access access = find(authentication);
        if (access == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        }
        return access;
    }

    boolean subscribed(Authentication authentication) {
        Access access = find(authentication);
        return access != null && access.subscriber();
    }

    Map<String, Object> fields(Authentication authentication) {
        Access access = find(authentication);
        Map<String, Object> fields = new HashMap<>();
        fields.put("subscriptionEndsAt", access == null ? null : access.endsAt());
        fields.put("subscriptionType", access == null ? null : access.subscriptionType());
        fields.put("subscriber", access != null && access.subscriber());
        fields.put("admin", access != null && access.admin());
        fields.put("tester", access != null && access.tester());
        return fields;
    }

    record Access(String email, OffsetDateTime endsAt, String subscriptionType, boolean admin, boolean tester, boolean subscriber) {
        boolean canTest() {
            return admin || tester;
        }

        boolean canPlayReleased() {
            return admin || subscriber;
        }
    }
}
