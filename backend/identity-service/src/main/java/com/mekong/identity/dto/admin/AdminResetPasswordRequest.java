package com.mekong.identity.dto.admin;

import jakarta.validation.constraints.Size;

public record AdminResetPasswordRequest(
        String temporaryPassword,

        @Size(max = 300, message = "Lý do tối đa 300 ký tự")
        String reason
) {
}
