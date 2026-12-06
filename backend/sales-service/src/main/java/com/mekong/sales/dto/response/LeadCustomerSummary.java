package com.mekong.sales.dto.response;

import java.util.UUID;

public record LeadCustomerSummary(UUID id, String fullName, String phone, String email) {
    @Override public String toString() { return "LeadCustomerSummary"; }
}
