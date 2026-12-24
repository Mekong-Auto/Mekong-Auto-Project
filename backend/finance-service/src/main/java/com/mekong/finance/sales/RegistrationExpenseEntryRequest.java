package com.mekong.finance.sales;

import com.mekong.finance.domain.PaymentMethod;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.UUID;

public record RegistrationExpenseEntryRequest(
        @NotNull UUID contractId,
        @NotNull @DecimalMin("0.01") BigDecimal amount,
        @NotBlank String currency,
        @NotNull PaymentMethod paymentMethod,
        @Size(max = 80) String referenceDocNo,
        @Size(max = 500) String note) {
}
