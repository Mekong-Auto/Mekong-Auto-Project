package com.mekong.identity.dto.admin;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record AdminRoleAssignRequest(
        @NotBlank(message = "Role không được để trống")
        String roleCode,

        @Size(max = 300, message = "Lý do tối đa 300 ký tự")
        String reason
) {
}
