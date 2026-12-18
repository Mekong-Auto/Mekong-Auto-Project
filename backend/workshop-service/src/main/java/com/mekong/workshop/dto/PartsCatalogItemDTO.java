package com.mekong.workshop.dto;

import java.math.BigDecimal;
import java.util.UUID;

public record PartsCatalogItemDTO(
        UUID partId,
        String partNumber,
        String partName,
        BigDecimal retailPrice,
        String status) {

    public PartsCatalogItemDTO(String partNumber, String partName, BigDecimal retailPrice, String status) {
        this(null, partNumber, partName, retailPrice, status);
    }
}
