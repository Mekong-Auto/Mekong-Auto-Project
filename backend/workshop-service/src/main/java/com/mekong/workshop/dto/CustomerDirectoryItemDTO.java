package com.mekong.workshop.dto;

import java.util.UUID;

public record CustomerDirectoryItemDTO(
        UUID customerId,
        String fullName,
        String phone,
        String email,
        boolean hasPortalAccount) {
}
