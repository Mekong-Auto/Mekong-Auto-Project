package com.mekong.sales.dto.response;

public record PaginationMeta(int page, int pageSize, long total, long totalPages) {
    public PaginationMeta {
        if (page < 1 || pageSize < 1 || total < 0 || totalPages != Math.ceilDiv(total, (long) pageSize)) {
            throw new IllegalArgumentException("Invalid one-based pagination metadata");
        }
    }
}
