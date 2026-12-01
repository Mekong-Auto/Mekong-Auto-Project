package com.mekong.identity.dto;

import jakarta.validation.constraints.NotBlank;

public record VerifyOtpRequest(
        @NotBlank(message = "Email hoặc số điện thoại không được để trống")
        String identifier,
        @NotBlank(message = "Mã OTP không được để trống")
        String otp
) {
}
