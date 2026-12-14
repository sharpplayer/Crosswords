package com.crosswords;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
public class SecurityConfig {
    @Bean
    SecurityFilterChain securityFilterChain(
            HttpSecurity http,
            ObjectProvider<ClientRegistrationRepository> registrations,
            @Value("${app.frontend-url:http://localhost:5173/}") String frontendUrl) throws Exception {
        http.authorizeHttpRequests(authorize -> authorize.anyRequest().permitAll());
        http.csrf(csrf -> csrf.ignoringRequestMatchers(
                "/api/auth/email/request", "/api/auth/email/verify", "/api/account/logout",
                "/api/weekly/*/check", "/api/puzzles/*/check"));

        if (registrations.getIfAvailable() != null) {
            http.oauth2Login(oauth -> oauth.defaultSuccessUrl(frontendUrl, true));
        }

        return http.build();
    }
}
