package com.mekong.finance.client;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;

import java.util.Optional;

/**
 * Trích xuất Bearer token hiện tại của caller từ SecurityContext để forward sang nguồn khi cần.
 * Không tự tạo credential hay dùng tài khoản dự phòng.
 */
final class CallerBearerTokenResolver {

    private CallerBearerTokenResolver() {
    }

    static Optional<String> resolveCurrentBearerToken() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication instanceof JwtAuthenticationToken jwtAuth && jwtAuth.getToken() != null) {
            String tokenValue = jwtAuth.getToken().getTokenValue();
            if (tokenValue != null && !tokenValue.isBlank()) {
                return Optional.of(tokenValue);
            }
        }
        return Optional.empty();
    }
}
