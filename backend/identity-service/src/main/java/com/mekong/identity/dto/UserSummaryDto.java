package com.mekong.identity.dto;

import java.util.List;
import java.util.UUID;

public record UserSummaryDto(
        UUID id,
        String username,
        String displayName,
        String email,
        String phone,
        String department,
        String userType,
        boolean mustChangePassword,
        List<String> roles,
        List<String> permissions,
        String defaultRoute
) {
}
