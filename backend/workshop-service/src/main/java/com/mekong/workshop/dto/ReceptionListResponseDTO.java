package com.mekong.workshop.dto;

import java.util.List;

public record ReceptionListResponseDTO(
        List<ReceptionListItemDTO> data,
        long totalElements,
        Meta meta) {
    public record Meta(long total) {
    }
}
