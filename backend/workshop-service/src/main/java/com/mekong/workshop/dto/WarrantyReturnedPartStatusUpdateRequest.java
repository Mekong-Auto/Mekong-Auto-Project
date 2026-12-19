package com.mekong.workshop.dto;

public record WarrantyReturnedPartStatusUpdateRequest(
        String returnStatus,
        String trackingNumber,
        String note) {
}
