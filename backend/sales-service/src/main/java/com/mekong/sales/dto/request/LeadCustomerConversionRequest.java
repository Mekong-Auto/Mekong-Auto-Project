package com.mekong.sales.dto.request;

import jakarta.validation.constraints.AssertTrue;
import java.util.UUID;

public record LeadCustomerConversionRequest(UUID customerId, boolean createNew) {
    @AssertTrue(message = "Choose one existing Customer or create a new Customer")
    public boolean isChoiceValid() {
        return (customerId != null) ^ createNew;
    }
}
