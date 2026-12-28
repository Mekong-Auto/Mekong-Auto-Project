package com.mekong.sales.dto.response;

import com.mekong.sales.entity.ContractStatus;
import com.mekong.sales.entity.ContractWorkflowStatus;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;

public record ContractReviewQueueItem(
        UUID contractId,
        String contractNumber,
        String vin,
        UUID customerId,
        String customerName,
        UUID salesStaffId,
        BigDecimal totalPrice,
        ContractStatus paymentStatus,
        ContractWorkflowStatus workflowStatus,
        OffsetDateTime createdAt,
        ContractSignedDocumentResponse latestSignedDocument) {
}
