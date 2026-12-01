package com.mekong.identity.dto;

import jakarta.validation.constraints.NotBlank;

public record LoginRequest(
        @NotBlank(message = "Email, số điện thoại hoặc tên đăng nhập không được để trống")
        String identifier,
        @NotBlank(message = "Mật khẩu không được để trống")
        String password,
        Boolean rememberMe
) {
    public boolean isRememberMe() {
        return Boolean.TRUE.equals(rememberMe);
    }
}
