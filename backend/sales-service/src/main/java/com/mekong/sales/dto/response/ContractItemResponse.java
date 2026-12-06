package com.mekong.sales.dto.response;

import com.mekong.sales.entity.ContractItemType;
import java.math.BigDecimal;
import java.util.UUID;

public record ContractItemResponse(UUID id, ContractItemType itemType, String itemName,
        int quantity, BigDecimal unitPrice, BigDecimal discountAmount, BigDecimal lineTotal, UUID promotionId) {
    @Override public String toString() { return "ContractItemResponse"; }
}
