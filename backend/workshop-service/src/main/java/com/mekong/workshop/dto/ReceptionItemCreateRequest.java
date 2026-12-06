package com.mekong.workshop.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ReceptionItemCreateRequest(
        @NotBlank @Size(max = 24) String itemType,
        @Size(max = 64) String itemCode,
        @Size(max = 160) String name,
        @Size(max = 2000) String description) {
}
