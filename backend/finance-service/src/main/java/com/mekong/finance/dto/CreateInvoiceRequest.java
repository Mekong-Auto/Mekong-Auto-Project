package com.mekong.finance.dto;

import com.mekong.finance.domain.InvoiceSourceType;
import jakarta.validation.constraints.NotNull;

import java.util.UUID;

public record CreateInvoiceRequest(
        @NotNull(message = "sourceType không được để trống")
        InvoiceSourceType sourceType,

        @NotNull(message = "sourceId không được để trống")
        UUID sourceId,

        UUID sourceRevisionId
) {
}
