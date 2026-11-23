package com.mekong.sales.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.mekong.sales.entity.*;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public record ContractResponse(UUID id, String contractNumber, UUID quotationId, UUID leadId, UUID customerId,
        ContractCustomerSummary customer, UUID salesStaffId, String vin, BigDecimal vehiclePrice,
        BigDecimal accessoryTotal, BigDecimal serviceFeeTotal, BigDecimal onBehalfTotal, BigDecimal totalPrice,
        BigDecimal paidAmount, ContractPaymentMethod paymentMethod, ContractStatus contractStatus,
        @JsonInclude(JsonInclude.Include.NON_NULL) List<ContractItemResponse> items,
        OffsetDateTime createdAt, OffsetDateTime updatedAt, OffsetDateTime cancelledAt, String cancelReason) {
    @Override public String toString() { return "ContractResponse"; }
}
