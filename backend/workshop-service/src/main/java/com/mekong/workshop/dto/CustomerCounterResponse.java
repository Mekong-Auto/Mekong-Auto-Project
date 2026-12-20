package com.mekong.workshop.dto;

import java.util.UUID;

public record CustomerCounterResponse(
        UUID customerId,
        String fullName,
        String phone,
        String email,
        boolean hasPortalAccount,
        boolean created) {
}
