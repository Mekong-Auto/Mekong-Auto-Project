package com.mekong.sales.dto.request;

import com.mekong.sales.entity.BankLoanDossierStatus;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

public class BankLoanDossierListRequest {
    private int page = 1;
    private int pageSize = 20;
    private UUID contractId;
    private UUID salesStaffId;
    private BankLoanDossierStatus status;
    private String sort = "createdAt,desc";

    public int getPage() { return page; }
    public void setPage(int value) { page = value; }
    public int getPageSize() { return pageSize; }
    public void setPageSize(int value) { pageSize = value; }
    public UUID getContractId() { return contractId; }
    public void setContractId(UUID value) { contractId = value; }
    public UUID getSalesStaffId() { return salesStaffId; }
    public void setSalesStaffId(UUID value) { salesStaffId = value; }
    public BankLoanDossierStatus getStatus() { return status; }
    public void setStatus(BankLoanDossierStatus value) { status = value; }
    public String getSort() { return sort; }
    public void setSort(String value) { sort = value; }
    public boolean isStaffFilterProvided() { return salesStaffId != null; }

    public Pageable pageable() {
        String[] parts = sort.split(",", 2);
        String field = switch (parts[0]) {
            case "createdAt", "updatedAt", "status", "bankName", "loanAmountRequested" -> parts[0];
            default -> throw new IllegalArgumentException("Invalid sort field");
        };
        Sort.Direction direction = parts.length == 2 && "asc".equalsIgnoreCase(parts[1])
                ? Sort.Direction.ASC : Sort.Direction.DESC;
        return PageRequest.of(Math.max(0, page - 1), Math.min(Math.max(1, pageSize), 100),
                Sort.by(direction, field).and(Sort.by(Sort.Direction.ASC, "id")));
    }
}
