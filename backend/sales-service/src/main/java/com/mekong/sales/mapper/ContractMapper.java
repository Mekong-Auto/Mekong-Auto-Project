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
                item.getId(), item.getItemType(), item.getItemCode(), item.getItemName(), item.getQuantity(),
                money(item.getUnitPrice()), money(item.getTotalAmount()))).toList();
        return new ContractResponse(contract.getId(), contract.getContractNumber(), contract.getQuotationId(),
                contract.getLeadId(), contract.getCustomerId(), summary, contract.getSalesStaffId(), contract.getVin(),
                money(contract.getVehiclePrice()), money(contract.getAccessoryTotal()), money(contract.getServiceFeeTotal()),
                money(contract.getOnBehalfTotal()), money(contract.getTotalPrice()), money(contract.getPaidAmount()),
                contract.getPaymentMethod(), contract.getContractStatus(), itemResponses, utc(contract.getCreatedAt()),
                utc(contract.getUpdatedAt()), utc(contract.getCancelledAt()), contract.getCancelReason());
    }

    private static BigDecimal money(BigDecimal value) { return value.setScale(2); }

    private static OffsetDateTime utc(OffsetDateTime value) {
        return value == null ? null : value.withOffsetSameInstant(ZoneOffset.UTC);
    }
}
