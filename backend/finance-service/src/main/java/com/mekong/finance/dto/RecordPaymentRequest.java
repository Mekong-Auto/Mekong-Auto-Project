package com.mekong.finance.dto;

import com.mekong.finance.domain.PaymentMethod;
import com.mekong.finance.domain.PaymentPurpose;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record RecordPaymentRequest(
        @NotNull(message = "paymentPurpose không được để trống")
        PaymentPurpose paymentPurpose,

        @NotNull(message = "amount không được để trống")
        BigDecimal amount,

        @NotBlank(message = "currency không được để trống")
        @Size(min = 3, max = 3, message = "currency phải gồm đúng 3 ký tự")
        String currency,

        @NotNull(message = "paymentMethod không được để trống")
        PaymentMethod paymentMethod
) {
}
