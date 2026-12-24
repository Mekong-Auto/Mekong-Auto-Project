package com.mekong.identity.dto.admin;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

public record AdminUserDto(
        UUID userId,
        String username,
        String fullName,
        String email,
        String phone,
        String department,
        String userType,
        List<String> roles,
        String primaryRole,
        String primaryRoleName,
        String portal,
        AdminAccountStatus status,
        boolean mustChangePassword,
        LocalDateTime lockedAt,
        LocalDateTime lastLoginAt,
        LocalDateTime createdAt,
        LocalDateTime updatedAt
) {
}
