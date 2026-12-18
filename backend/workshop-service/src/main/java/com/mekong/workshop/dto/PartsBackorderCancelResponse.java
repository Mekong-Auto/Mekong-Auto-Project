package com.mekong.workshop.dto;

import com.fasterxml.jackson.annotation.JsonFormat;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

public record PartsBackorderCancelResponse(
        UUID poId,
        String poNumber,
        String orderStatus,
        @JsonFormat(shape = JsonFormat.Shape.STRING, pattern = "yyyy-MM-dd")
        LocalDate expectedDeliveryDate,
        UUID createdBy,
        LocalDateTime createdAt,
        LocalDateTime cancelledAt,
        String cancelReason,
        UUID targetJobCardId,
        Integer totalItems,
        Integer totalQuantityOrdered,
        Integer totalQuantityReceived,
        List<PartsBackorderItemResponse> items) {
}
