package com.mekong.finance.sales;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.mekong.finance.domain.PaymentMethod;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;

/** Amount is this receipt's increment; the server derives the absolute total sent to Sales. */
public record SalesReceiptRequest(@NotNull BigDecimal amount, @NotNull String currency, @NotNull PaymentMethod paymentMethod) {
    @JsonAnySetter public void rejectUnknown(String name, Object value) {
        throw new IllegalArgumentException("Unsupported Sales receipt field");
    }
}
