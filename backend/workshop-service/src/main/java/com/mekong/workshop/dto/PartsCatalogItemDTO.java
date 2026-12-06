package com.mekong.workshop.dto;

import java.math.BigDecimal;

public record PartsCatalogItemDTO(
        String partNumber,
        String partName,
        BigDecimal retailPrice,
        String status) {
}
