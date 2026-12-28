package com.mekong.sales.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.mekong.sales.entity.*;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public record ContractResponse(UUID id, String contractNumber, UUID quotationId, UUID reservationId, UUID leadId, UUID customerId,
        ContractCustomerSummary customer, UUID salesStaffId, String vin, BigDecimal totalPrice,
        BigDecimal paidAmount, ContractStatus contractStatus, ContractPaymentMethod paymentMethodExpected,
        OffsetDateTime signedAt, boolean pdiPassedSnapshot,
        @JsonInclude(JsonInclude.Include.NON_NULL) List<ContractItemResponse> items,
        OffsetDateTime createdAt, OffsetDateTime updatedAt,
        @JsonInclude(JsonInclude.Include.NON_NULL) Map<String, String> printSupplement) {
    @Override public String toString() { return "ContractResponse"; }
}
