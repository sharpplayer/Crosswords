package com.crosswords;

import java.util.Map;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.security.web.authentication.logout.SecurityContextLogoutHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/account")
public class AccountController {
    private final ObjectProvider<ClientRegistrationRepository> registrations;
    private final AccountAccess access;

    public AccountController(ObjectProvider<ClientRegistrationRepository> registrations, AccountAccess access) {
        this.registrations = registrations;
        this.access = access;
    }

    @GetMapping("/providers")
    Map<String, Boolean> providers() {
        ClientRegistrationRepository repository = registrations.getIfAvailable();
        return Map.of("google", repository != null && repository.findByRegistrationId("google") != null);
    }

    @GetMapping("/me")
    ResponseEntity<Map<String, Object>> me(Authentication authentication) {
        Map<String, Object> fields = access.fields(authentication);
        if (authentication != null && authentication.getPrincipal() instanceof EmailAccount account) {
            fields.putAll(Map.of("provider", "email", "name", "", "email", account.email()));
            return ResponseEntity.ok(fields);
        }
        if (!(authentication instanceof OAuth2AuthenticationToken oauth)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }

        OAuth2User user = oauth.getPrincipal();
        String displayName = user.getAttribute("name");
        String email = user.getAttribute("email");

        fields.putAll(Map.of(
                "provider", oauth.getAuthorizedClientRegistrationId(),
                "name", displayName == null ? "" : displayName,
                "email", email == null ? "" : email));
        return ResponseEntity.ok(fields);
    }

    @PostMapping("/logout")
    ResponseEntity<Void> logout(
            Authentication authentication,
            HttpServletRequest request,
            HttpServletResponse response) {
        new SecurityContextLogoutHandler().logout(request, response, authentication);
        return ResponseEntity.noContent().build();
    }
}
