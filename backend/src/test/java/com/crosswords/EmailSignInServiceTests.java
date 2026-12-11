package com.crosswords;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

@SpringBootTest
class EmailSignInServiceTests {
    private static final Pattern TOKEN = Pattern.compile("#token=([A-Za-z0-9_-]+)");

    @Autowired
    private EmailSignInService signIn;

    @Autowired
    private JdbcTemplate jdbc;

    @MockitoBean
    private JavaMailSender mailSender;

    @BeforeEach
    void clearData() {
        jdbc.update("DELETE FROM email_login_tokens");
        jdbc.update("DELETE FROM accounts");
    }

    @Test
    void linkCreatesAnAccountOnlyAfterVerificationAndCannotBeReused() {
        signIn.requestLink("  Reader@Example.com ");
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM accounts", Integer.class)).isZero();

        ArgumentCaptor<SimpleMailMessage> message = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mailSender).send(message.capture());
        assertThat(message.getValue().getTo()).containsExactly("reader@example.com");
        Matcher matcher = TOKEN.matcher(message.getValue().getText());
        assertThat(matcher.find()).isTrue();
        String token = matcher.group(1);

        EmailAccount account = signIn.verify(token);
        assertThat(account.email()).isEqualTo("reader@example.com");
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM accounts", Integer.class)).isEqualTo(1);
        assertThatThrownBy(() -> signIn.verify(token)).isInstanceOf(BadCredentialsException.class);
    }

    @Test
    void expiredLinkIsRejectedAndNewRequestsAreThrottled() {
        signIn.requestLink("reader@example.com");
        signIn.requestLink("reader@example.com");
        verify(mailSender, times(1)).send(org.mockito.ArgumentMatchers.any(SimpleMailMessage.class));

        ArgumentCaptor<SimpleMailMessage> message = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mailSender).send(message.capture());
        Matcher matcher = TOKEN.matcher(message.getValue().getText());
        assertThat(matcher.find()).isTrue();
        jdbc.update("UPDATE email_login_tokens SET expires_at = ?", Timestamp.from(Instant.now().minusSeconds(1)));

        String token = matcher.group(1);
        assertThatThrownBy(() -> signIn.verify(token)).isInstanceOf(BadCredentialsException.class);
    }
}
