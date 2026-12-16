package com.mekong.identity.dto;

import java.util.UUID;

public record CustomerDirectoryItem(
        UUID customerId,
        String fullName,
        String phone,
        String email,
        boolean hasPortalAccount) {
}
