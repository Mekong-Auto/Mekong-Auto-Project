package com.mekong.identity.dto.admin;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record AdminStatusChangeRequest(
        @NotNull(message = "Trạng thái không được để trống")
        AdminAccountStatus status,

        @Size(max = 300, message = "Lý do tối đa 300 ký tự")
        String reason
) {
}
