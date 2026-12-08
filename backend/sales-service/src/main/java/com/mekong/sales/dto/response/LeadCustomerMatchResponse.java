package com.mekong.sales.dto.response;

import java.util.List;
import java.util.UUID;

public record LeadCustomerMatchResponse(
        UUID id,
        String fullName,
        String phone,
        String email,
        List<String> matchedBy) {}
