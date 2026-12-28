package com.mekong.sales.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ContractDocumentDecisionRequest(
        @NotBlank @Size(max = 1000) String note) {
}
