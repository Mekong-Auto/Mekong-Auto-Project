package com.mekong.sales.service;

import com.mekong.sales.entity.ContractItemType;
import com.mekong.sales.entity.SalesContractItem;
import com.mekong.sales.entity.SalesQuotation;
import com.mekong.sales.exception.ContractException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

public final class ContractItemSnapshotPolicy {
    private static final int MAX_ITEM_NAME_LENGTH = 200;
    private static final BigDecimal ZERO = new BigDecimal("0.00");

    private ContractItemSnapshotPolicy() {
    }

    public static List<SalesContractItem> createSnapshot(
            UUID contractId,
            SalesQuotation quotation,
            BigDecimal contractTotal) {
        if (contractId == null || quotation == null || contractTotal == null) {
            throw inconsistent();
        }

        BigDecimal basePrice = money(quotation.getBasePrice());
        BigDecimal discountAmount = money(quotation.getDiscountAmount());
        BigDecimal accessoriesAmount = money(quotation.getAccessoriesAmount());
        BigDecimal insuranceEstimated = money(quotation.getInsuranceEstimated());
        BigDecimal expectedTotal = money(contractTotal);

        if (basePrice.signum() <= 0 || discountAmount.compareTo(basePrice) > 0) {
            throw inconsistent();
        }

        BigDecimal vehicleLineTotal = money(basePrice.subtract(discountAmount));

        UUID vehiclePromotionId = quotation.getPromotionSnapshot() != null
                ? quotation.getPromotionId()
                : null;

        List<SalesContractItem> items = new ArrayList<>(3);
        items.add(SalesContractItem.snapshot(
                contractId,
                ContractItemType.VEHICLE,
                buildVehicleItemName(quotation),
                1,
                basePrice,
                discountAmount,
                vehicleLineTotal,
                vehiclePromotionId));

        if (accessoriesAmount.signum() > 0) {
            items.add(SalesContractItem.snapshot(
                    contractId,
                    ContractItemType.ACCESSORY,
                    "Tổng phụ kiện theo báo giá",
                    1,
                    accessoriesAmount,
                    ZERO,
                    accessoriesAmount));
        }

        if (insuranceEstimated.signum() > 0) {
            items.add(SalesContractItem.snapshot(
                    contractId,
                    ContractItemType.INSURANCE,
                    "Tổng bảo hiểm ước tính theo báo giá",
                    1,
                    insuranceEstimated,
                    ZERO,
                    insuranceEstimated));
        }

        BigDecimal sum = items.stream()
                .map(SalesContractItem::getLineTotal)
                .reduce(ZERO, BigDecimal::add);

        if (sum.compareTo(expectedTotal) != 0) {
            throw inconsistent();
        }

        return List.copyOf(items);
    }

    private static String buildVehicleItemName(SalesQuotation quotation) {
        String code = quotation.getQuotationCode();
        String name;
        if (code != null && !code.isBlank()) {
            name = "Xe theo báo giá " + code.strip();
        } else {
            Integer variantId = quotation.getVariantId();
            if (variantId == null || variantId <= 0) {
                throw inconsistent();
            }
            name = "Xe theo phiên bản #" + variantId;
        }
        if (name.isBlank()) {
            throw inconsistent();
        }
        return name.length() > MAX_ITEM_NAME_LENGTH
                ? name.substring(0, MAX_ITEM_NAME_LENGTH)
                : name;
    }

    private static BigDecimal money(BigDecimal value) {
        if (value == null) {
            throw inconsistent();
        }
        final BigDecimal scaled;
        try {
            scaled = value.setScale(2, RoundingMode.UNNECESSARY);
        } catch (ArithmeticException exception) {
            throw inconsistent();
        }
        if (scaled.signum() < 0 || scaled.compareTo(QuotationPricingPolicy.MAX) > 0) {
            throw inconsistent();
        }
        return scaled;
    }

    private static ContractException inconsistent() {
        return new ContractException(500, "CONTRACT_AMOUNT_INCONSISTENT");
    }
}
