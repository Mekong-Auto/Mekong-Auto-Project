package com.mekong.identity.dto;

import jakarta.validation.constraints.NotBlank;

public record ResetPasswordRequest(
        @NotBlank(message = "Email hoặc số điện thoại không được để trống")
        String identifier,
        @NotBlank(message = "Mã OTP không được để trống")
        String otp,
        @NotBlank(message = "Mật khẩu mới không được để trống")
        String newPassword,
        @NotBlank(message = "Xác nhận mật khẩu mới không được để trống")
        String confirmPassword
) {
}
