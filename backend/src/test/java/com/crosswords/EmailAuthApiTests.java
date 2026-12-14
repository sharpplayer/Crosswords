package com.crosswords;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class EmailAuthApiTests {
    private static final Pattern TOKEN = Pattern.compile("#token=([A-Za-z0-9_-]+)");

    @Autowired
    private MockMvc mvc;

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
    void emailLinkSignsInAndSessionCanReadAccount() throws Exception {
        mvc.perform(post("/api/auth/email/request")
                        .contentType("application/json")
                        .content("{\"email\":\"reader@example.com\"}"))
                .andExpect(status().isAccepted());

        ArgumentCaptor<SimpleMailMessage> message = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mailSender).send(message.capture());
        Matcher matcher = TOKEN.matcher(message.getValue().getText());
        assertThat(matcher.find()).isTrue();
        String token = matcher.group(1);

        MockHttpSession session = (MockHttpSession) mvc.perform(post("/api/auth/email/verify")
                        .contentType("application/json")
                        .content("{\"token\":\"" + token + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.provider").value("email"))
                .andReturn().getRequest().getSession(false);

        mvc.perform(get("/api/account/me").session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value("reader@example.com"))
                .andExpect(jsonPath("$.subscriptionType").value("standard"));

        mvc.perform(post("/api/account/logout").session(session))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/account/me").session(session))
                .andExpect(status().isUnauthorized());

        mvc.perform(post("/api/auth/email/verify")
                        .contentType("application/json")
                        .content("{\"token\":\"" + token + "\"}"))
                .andExpect(status().isBadRequest());
    }
}
