package com.mekong.identity.dto;

import jakarta.validation.constraints.NotBlank;

public record ForgotPasswordRequest(
        @NotBlank(message = "Email hoặc số điện thoại không được để trống")
        String identifier
) {
}
