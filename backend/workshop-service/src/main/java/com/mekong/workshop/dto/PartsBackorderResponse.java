package com.mekong.workshop.dto;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import com.mekong.workshop.util.UtcToVietnamOffsetDateTimeDeserializer;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public record PartsBackorderResponse(
        UUID poId,
        String poNumber,
        String orderStatus,
        @JsonFormat(shape = JsonFormat.Shape.STRING, pattern = "yyyy-MM-dd")
        LocalDate expectedDeliveryDate,
        UUID createdBy,
        @JsonDeserialize(using = UtcToVietnamOffsetDateTimeDeserializer.class)
        OffsetDateTime createdAt,
        UUID targetJobCardId,
        Integer totalItems,
        Integer totalQuantityOrdered,
        Integer totalQuantityReceived,
        List<PartsBackorderItemResponse> items) {
}