package com.mekong.sales.dto.request;

import com.mekong.sales.entity.*;
import com.mekong.sales.security.CurrentActor;
import jakarta.validation.constraints.*;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;

public class ContractListRequest {
    @Min(1) private int page = 1;
    @Min(1) @Max(100) private int pageSize = 20;
    @Pattern(regexp = "^(createdAt|totalPrice),(asc|desc)$")
    private String sort = "createdAt,desc";
    private UUID reservationId, quotationId, leadId, customerId, salesStaffId;
    private ContractPaymentMethod paymentMethodExpected;
    private ContractStatus contractStatus;
    private String q;

    public int getPage() { return page; }
    public void setPage(int value) { page = value; }
    public int getPageSize() { return pageSize; }
    public void setPageSize(int value) { pageSize = value; }
    public String getSort() { return sort; }
    public void setSort(String value) { sort = value; }
    public UUID getReservationId() { return reservationId; }
    public void setReservationId(String value) { reservationId = CurrentActor.parseUserId(value); }
    public UUID getQuotationId() { return quotationId; }
    public void setQuotationId(String value) { quotationId = CurrentActor.parseUserId(value); }
    public UUID getLeadId() { return leadId; }
    public void setLeadId(String value) { leadId = CurrentActor.parseUserId(value); }
    public UUID getCustomerId() { return customerId; }
    public void setCustomerId(String value) { customerId = CurrentActor.parseUserId(value); }
    public UUID getSalesStaffId() { return salesStaffId; }
    public void setSalesStaffId(String value) { salesStaffId = CurrentActor.parseUserId(value); }
    public ContractPaymentMethod getPaymentMethodExpected() { return paymentMethodExpected; }
    public void setPaymentMethodExpected(ContractPaymentMethod value) { paymentMethodExpected = value; }
    public ContractStatus getContractStatus() { return contractStatus; }
    public void setContractStatus(ContractStatus value) { contractStatus = value; }
    public String getQ() { return q; }
    public void setQ(String value) { q = value == null ? null : value.strip(); }

    public PageRequest pageable() {
        String[] parts = sort.split(",");
        var order = Sort.by(Sort.Direction.fromString(parts[1]), parts[0]).and(Sort.by("id"));
        return PageRequest.of(page - 1, pageSize, order);
    }
}
