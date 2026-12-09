package com.mekong.workshop.dto;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.mekong.workshop.util.VietnamLocalDateTimeSerializer;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

public record ServiceQuotationSummaryDTO(
        UUID quotationId,
        UUID jobCardId,
        String jobCardNumber,
        String vin,
        String customerName,
        String status,
        Integer quotationVersion,
        boolean isCurrent,
        BigDecimal totalLaborCost,
        BigDecimal totalPartsCost,
        BigDecimal taxAmount,
        BigDecimal grandTotal,
        @JsonSerialize(using = VietnamLocalDateTimeSerializer.class) LocalDateTime createdAt,
        @JsonSerialize(using = VietnamLocalDateTimeSerializer.class) LocalDateTime sentAt,
        @JsonSerialize(using = VietnamLocalDateTimeSerializer.class) LocalDateTime customerApprovedAt,
        @JsonSerialize(using = VietnamLocalDateTimeSerializer.class) LocalDateTime customerRejectedAt,
        @JsonSerialize(using = VietnamLocalDateTimeSerializer.class) LocalDateTime partsReservedAt,
        String rejectionReason,
        UUID approvedBy,
        String approvalChannel,
        @JsonSerialize(using = VietnamLocalDateTimeSerializer.class) LocalDateTime approvedAt) {
}
