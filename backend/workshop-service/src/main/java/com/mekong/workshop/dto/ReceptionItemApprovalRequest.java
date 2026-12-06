package com.mekong.workshop.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ReceptionItemApprovalRequest(
        @NotBlank @Size(max = 20) String status,
        @Size(max = 1000) String reason) {
}
