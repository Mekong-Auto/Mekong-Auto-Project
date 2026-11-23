package com.mekong.sales.dto.response;

import java.util.UUID;

public record ContractCustomerSummary(UUID id, String fullName, String phone) {
    @Override public String toString() { return "ContractCustomerSummary"; }
}
