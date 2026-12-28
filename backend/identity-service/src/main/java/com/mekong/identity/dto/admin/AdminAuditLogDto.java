package com.mekong.identity.dto.admin;

import java.time.LocalDateTime;
import java.util.Map;
import java.util.UUID;

public record AdminAuditLogDto(
        Long logId,
        UUID actorUserId,
        String action,
        String entityName,
        String entityId,
        Map<String, Object> oldValues,
        Map<String, Object> newValues,
        String ipAddress,
        LocalDateTime createdAt
) {
}
