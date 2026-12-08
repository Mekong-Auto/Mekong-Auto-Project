package com.mekong.sales.dto.response;

import java.util.List;

public record LeadCustomerConversionPreview(
        List<LeadCustomerMatchResponse> matches,
        boolean matchesRequireManager) {}
