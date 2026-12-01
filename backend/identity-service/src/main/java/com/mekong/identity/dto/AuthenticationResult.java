package com.mekong.identity.dto;

public record AuthenticationResult(
        AuthResponse response,
        String refreshToken,
        PortalType portalType,
        long refreshTtlSeconds
) {
}
