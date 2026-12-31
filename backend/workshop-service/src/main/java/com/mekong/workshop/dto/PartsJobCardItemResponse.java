package com.mekong.workshop.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import java.util.UUID;

@JsonIgnoreProperties(ignoreUnknown = true)
public record PartsJobCardItemResponse(
        UUID itemId,
        UUID jobCardId,
        UUID quotationId,
        Integer quotationVersion,
        UUID partId,
        String partNumber,
        String partName,
        Integer quantityRequested,
        Integer quantityIssued,
        String status) {

    public PartsJobCardItemResponse(
            UUID itemId,
            UUID jobCardId,
            UUID partId,
            String partNumber,
            String partName,
            Integer quantityRequested,
            Integer quantityIssued,
            String status) {
        this(itemId, jobCardId, null, null, partId, partNumber, partName,
                quantityRequested, quantityIssued, status);
    }
}
