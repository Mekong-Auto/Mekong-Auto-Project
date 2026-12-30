package com.mekong.sales.mapper;

import com.mekong.sales.dto.response.*;
import com.mekong.sales.entity.*;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import org.springframework.stereotype.Component;

@Component
public class ContractMapper {
    public ContractResponse response(SalesContract contract, Customer customer, List<SalesContractItem> items) {
        var summary = customer == null ? null : new ContractCustomerSummary(customer.getCustomerId(), customer.getFullName(), customer.getPhone());
        var itemResponses = items == null ? null : items.stream().map(item -> new ContractItemResponse(
                item.getId(), item.getItemType(), item.getItemName(), item.getQuantity(),
                money(item.getUnitPrice()), money(item.getDiscountAmount()), money(item.getLineTotal()), item.getPromotionId())).toList();
        return new ContractResponse(contract.getId(), contract.getContractNumber(), contract.getQuotationId(), contract.getReservationId(),
                contract.getLeadId(), contract.getCustomerId(), summary, contract.getSalesStaffId(), contract.getVin(),
                money(contract.getTotalPrice()), money(contract.getPaidAmount()), contract.getContractStatus(),
                contract.getPaymentMethodExpected(), utc(contract.getSignedAt()), contract.isPdiPassedSnapshot(),
                itemResponses, utc(contract.getCreatedAt()), utc(contract.getUpdatedAt()), items == null ? null : contract.getPrintSupplement());
    }

    private static BigDecimal money(BigDecimal value) { return value.setScale(2); }

    private static OffsetDateTime utc(OffsetDateTime value) {
        return value == null ? null : value.withOffsetSameInstant(ZoneOffset.UTC);
    }
}
