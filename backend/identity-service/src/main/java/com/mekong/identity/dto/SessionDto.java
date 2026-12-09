package com.mekong.identity.dto;

public record SessionDto(
        String sessionId,
        String portalType,
        String deviceInfo,
        String ipAddress,
        String createdAt,
        String expiresAt,
        boolean current
) {
}
