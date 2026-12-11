package com.crosswords;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class EmailSignInService {
    private static final Duration TOKEN_LIFETIME = Duration.ofMinutes(15);
    private static final SecureRandom RANDOM = new SecureRandom();

    private final JdbcTemplate jdbc;
    private final ObjectProvider<JavaMailSender> mailSenders;
    private final String mailFrom;
    private final String smtpHost;
    private final String frontendUrl;
    private final Clock clock;

    public EmailSignInService(
            JdbcTemplate jdbc,
            ObjectProvider<JavaMailSender> mailSenders,
            @Value("${app.mail-from:}") String mailFrom,
            @Value("${spring.mail.host:}") String smtpHost,
            @Value("${app.frontend-url:http://localhost:5173/}") String frontendUrl,
            Clock clock) {
        this.jdbc = jdbc;
        this.mailSenders = mailSenders;
        this.mailFrom = mailFrom;
        this.smtpHost = smtpHost;
        this.frontendUrl = frontendUrl.endsWith("/") ? frontendUrl : frontendUrl + "/";
        this.clock = clock;
    }

    public void requestLink(String inputEmail) {
        String email = normalizeEmail(inputEmail);
        JavaMailSender mailSender = mailSenders.getIfAvailable();
        if (smtpHost.isBlank() || mailFrom.isBlank() || mailSender == null) {
            throw new MailUnavailableException();
        }

        Instant now = clock.instant();
        Integer recent = jdbc.queryForObject(
                "SELECT COUNT(*) FROM email_login_tokens WHERE email = ? AND created_at > ?",
                Integer.class, email, java.sql.Timestamp.from(now.minus(Duration.ofHours(1))));
        Integer veryRecent = jdbc.queryForObject(
                "SELECT COUNT(*) FROM email_login_tokens WHERE email = ? AND created_at > ?",
                Integer.class, email, java.sql.Timestamp.from(now.minus(Duration.ofMinutes(1))));
        if (recent != null && recent >= 3 || veryRecent != null && veryRecent > 0) {
            return;
        }

        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        String tokenHash = hash(token);
        jdbc.update(
                "INSERT INTO email_login_tokens (id, email, token_hash, created_at, expires_at) VALUES (?, ?, ?, ?, ?)",
                UUID.randomUUID(), email, tokenHash,
                java.sql.Timestamp.from(now), java.sql.Timestamp.from(now.plus(TOKEN_LIFETIME)));

        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(mailFrom);
        message.setTo(email);
        message.setSubject("Sign in to Crosswords");
        message.setText("Open this link to sign in to Crosswords:\n\n"
                + frontendUrl + "sign-in/verify#token=" + token
                + "\n\nThe link expires in 15 minutes. If you did not request it, ignore this email.");
        try {
            mailSender.send(message);
        } catch (MailException exception) {
            jdbc.update("DELETE FROM email_login_tokens WHERE token_hash = ?", tokenHash);
            throw new MailUnavailableException();
        }

        jdbc.update("UPDATE email_login_tokens SET used_at = ? WHERE email = ? AND token_hash <> ? AND used_at IS NULL",
                java.sql.Timestamp.from(now), email, tokenHash);
    }

    @Transactional
    public EmailAccount verify(String token) {
        if (token == null || !token.matches("[A-Za-z0-9_-]{43}")) {
            throw new BadCredentialsException("Invalid sign-in link");
        }

        String tokenHash = hash(token);
        Instant now = clock.instant();
        List<String> emails = jdbc.queryForList(
                "SELECT email FROM email_login_tokens WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?",
                String.class, tokenHash, java.sql.Timestamp.from(now));
        if (emails.size() != 1) {
            throw new BadCredentialsException("Invalid sign-in link");
        }

        int consumed = jdbc.update(
                "UPDATE email_login_tokens SET used_at = ? WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?",
                java.sql.Timestamp.from(now), tokenHash, java.sql.Timestamp.from(now));
        if (consumed != 1) {
            throw new BadCredentialsException("Invalid sign-in link");
        }

        String email = emails.getFirst();
        jdbc.update("INSERT INTO accounts (id, email, created_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING",
                UUID.randomUUID(), email, java.sql.Timestamp.from(now));
        return findAccounts(email).getFirst();
    }

    @Scheduled(cron = "0 0 3 * * *")
    public void removeOldTokens() {
        Instant now = clock.instant();
        jdbc.update("DELETE FROM email_login_tokens WHERE expires_at < ? OR used_at < ?",
                java.sql.Timestamp.from(now), java.sql.Timestamp.from(now.minus(Duration.ofDays(1))));
    }

    private List<EmailAccount> findAccounts(String email) {
        return jdbc.query("SELECT id, email FROM accounts WHERE email = ?",
                (result, row) -> new EmailAccount(result.getObject("id", UUID.class), result.getString("email")), email);
    }

    private static String normalizeEmail(String inputEmail) {
        if (inputEmail == null) {
            throw new IllegalArgumentException("Enter a valid email address");
        }
        String email = inputEmail.trim().toLowerCase(Locale.ROOT);
        if (email.length() > 320 || !email.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")) {
            throw new IllegalArgumentException("Enter a valid email address");
        }
        return email;
    }

    private static String hash(String token) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 is unavailable", exception);
        }
    }

    public static class MailUnavailableException extends RuntimeException {
    }
}
