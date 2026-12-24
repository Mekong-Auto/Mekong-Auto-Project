package com.mekong.identity.dto.admin;

public record AdminRoleDto(
        Short roleId,
        String roleCode,
        String roleName,
        String description,
        String portal
) {
}
