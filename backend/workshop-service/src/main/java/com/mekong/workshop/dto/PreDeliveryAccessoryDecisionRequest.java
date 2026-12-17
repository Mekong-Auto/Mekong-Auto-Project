package com.mekong.workshop.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record PreDeliveryAccessoryDecisionRequest(
        @NotBlank @Size(max = 1000) String reason,
        @Size(max = 1000) String advisorNotes) {
}
