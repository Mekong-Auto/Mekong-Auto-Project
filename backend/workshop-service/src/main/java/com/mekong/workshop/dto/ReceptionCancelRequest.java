package com.mekong.workshop.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ReceptionCancelRequest(@NotBlank @Size(max = 1000) String reason) {
}
