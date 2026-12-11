package com.crosswords;

import java.util.List;
import java.util.Map;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth/email")
public class EmailAuthController {
    private final EmailSignInService signIn;
    private final HttpSessionSecurityContextRepository securityContexts = new HttpSessionSecurityContextRepository();

    public EmailAuthController(EmailSignInService signIn) {
        this.signIn = signIn;
    }

    @PostMapping("/request")
    ResponseEntity<Map<String, String>> request(@RequestBody EmailRequest request) {
        signIn.requestLink(request.email());
        return ResponseEntity.accepted().body(Map.of(
                "message", "If the address can receive mail, a sign-in link is on its way."));
    }

    @PostMapping("/verify")
    Map<String, String> verify(
            @RequestBody VerifyRequest request,
            HttpServletRequest servletRequest,
            HttpServletResponse servletResponse) {
        EmailAccount account = signIn.verify(request.token());
        if (servletRequest.getSession(false) != null) {
            servletRequest.changeSessionId();
        }

        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(
                account, null, List.of(new SimpleGrantedAuthority("ROLE_USER"))));
        SecurityContextHolder.setContext(context);
        securityContexts.saveContext(context, servletRequest, servletResponse);
        return Map.of("provider", "email", "name", "", "email", account.email());
    }

    @ExceptionHandler({IllegalArgumentException.class, BadCredentialsException.class})
    ResponseEntity<Map<String, String>> badRequest(RuntimeException exception) {
        return ResponseEntity.badRequest().body(Map.of("message", exception.getMessage()));
    }

    @ExceptionHandler(EmailSignInService.MailUnavailableException.class)
    ResponseEntity<Map<String, String>> mailUnavailable() {
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                .body(Map.of("message", "Email sign-in is temporarily unavailable."));
    }

    record EmailRequest(String email) {
    }

    record VerifyRequest(String token) {
    }
}
