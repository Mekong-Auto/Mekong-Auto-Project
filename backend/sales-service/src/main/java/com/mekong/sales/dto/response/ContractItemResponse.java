package com.mekong.sales.dto.response;

import com.mekong.sales.entity.ContractItemType;
import java.math.BigDecimal;
import java.util.UUID;

public record ContractItemResponse(UUID id, ContractItemType itemType, String itemCode, String itemName,
        int quantity, BigDecimal unitPrice, BigDecimal totalAmount) {
    @Override public String toString() { return "ContractItemResponse"; }
}
