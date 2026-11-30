package com.mekong.identity.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ChangePasswordRequest(
        @NotBlank(message = "Mật khẩu hiện tại không được để trống")
        String currentPassword,
        @NotBlank(message = "Mật khẩu mới không được để trống")
        @Size(min = 12, max = 128, message = "Mật khẩu mới phải có từ 12 đến 128 ký tự")
        String newPassword
) {
}
