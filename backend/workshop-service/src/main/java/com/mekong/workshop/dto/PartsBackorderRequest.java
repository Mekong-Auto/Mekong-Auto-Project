package com.mekong.workshop.dto;

import com.fasterxml.jackson.annotation.JsonFormat;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public record PartsBackorderRequest(
        List<PartsBackorderItemRequest> items,
        UUID requestId,
        UUID createdBy,
        @JsonFormat(shape = JsonFormat.Shape.STRING, pattern = "yyyy-MM-dd")
        LocalDate expectedDeliveryDate,
        String notes) {
}
