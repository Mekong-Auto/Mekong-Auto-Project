package com.mekong.sales.dto.response;

import com.mekong.sales.entity.ContractPaymentMethod;
import com.mekong.sales.entity.ContractStatus;
import com.mekong.sales.entity.SalesContract;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.UUID;

public record CustomerContractSummaryDto(
        UUID id,
        String contractNumber,
        String vin,
        ContractStatus contractStatus,
        ContractPaymentMethod paymentMethodExpected,
        BigDecimal totalPrice,
        BigDecimal paidAmount,
        BigDecimal remainingAmount,
        boolean pdiPassedSnapshot,
        OffsetDateTime signedAt,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt) {

    public static CustomerContractSummaryDto from(SalesContract contract) {
        BigDecimal total = money(contract.getTotalPrice());
        BigDecimal paid = money(contract.getPaidAmount());
        BigDecimal remaining = total.subtract(paid).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
        return new CustomerContractSummaryDto(
                contract.getId(),
                contract.getContractNumber(),
                contract.getVin(),
                contract.getContractStatus(),
                contract.getPaymentMethodExpected(),
                total,
                paid,
                remaining,
                contract.isPdiPassedSnapshot(),
                utc(contract.getSignedAt()),
                utc(contract.getCreatedAt()),
                utc(contract.getUpdatedAt()));
    }

    private static BigDecimal money(BigDecimal value) {
        return value == null ? BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP) : value.setScale(2, RoundingMode.HALF_UP);
    }

    private static OffsetDateTime utc(OffsetDateTime value) {
        return value == null ? null : value.withOffsetSameInstant(ZoneOffset.UTC);
    }

    @Override
    public String toString() {
        return "CustomerContractSummaryDto";
    }
}
