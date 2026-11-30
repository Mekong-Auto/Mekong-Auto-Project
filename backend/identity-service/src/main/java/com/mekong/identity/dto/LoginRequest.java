package com.mekong.identity.dto;

import jakarta.validation.constraints.NotBlank;

public record LoginRequest(
        @NotBlank(message = "Tên đăng nhập hoặc email không được để trống")
        String identifier,
        @NotBlank(message = "Mật khẩu không được để trống")
        String password
) {
}
