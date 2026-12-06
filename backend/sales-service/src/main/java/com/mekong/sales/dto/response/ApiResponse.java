package com.mekong.sales.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record ApiResponse<T>(T data, String message, PaginationMeta meta) {
    public static <T> ApiResponse<T> of(T data) {
        return new ApiResponse<>(data, null, null);
    }
}
