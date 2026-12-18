package com.mekong.vehicle.security;

import java.time.Duration;
import java.util.List;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtTimestampValidator;
import org.springframework.security.oauth2.jwt.JwtValidators;

final class JwtValidation {
    private static final OAuth2Error INVALID_AUDIENCE =
            new OAuth2Error("invalid_token", "Invalid token audience", null);
    private static final OAuth2Error INVALID_SUBJECT =
            new OAuth2Error("invalid_token", "Invalid token subject", null);

    private JwtValidation() {
    }

    static OAuth2TokenValidator<Jwt> validator(String issuer, String audience) {
        return new DelegatingOAuth2TokenValidator<>(
                JwtValidators.createDefaultWithIssuer(issuer),
                new JwtTimestampValidator(Duration.ofSeconds(30)),
                token -> hasAudience(token, audience)
                        ? OAuth2TokenValidatorResult.success()
                        : OAuth2TokenValidatorResult.failure(INVALID_AUDIENCE),
                token -> hasUuidSubject(token)
                        ? OAuth2TokenValidatorResult.success()
                        : OAuth2TokenValidatorResult.failure(INVALID_SUBJECT));
    }

    private static boolean hasAudience(Jwt token, String expected) {
        List<String> audiences = token.getAudience();
        return audiences != null && audiences.contains(expected);
    }

    private static boolean hasUuidSubject(Jwt token) {
        String subject = token.getSubject();
        if (subject == null) {
            return false;
        }
        try {
            CurrentActor.parseUserId(subject);
            return true;
        } catch (IllegalArgumentException ex) {
            return false;
        }
    }
}
