package com.mekong.sales.dto.request;

import com.mekong.sales.entity.VinHoldType;
import com.mekong.sales.entity.VinReservationStatus;
import com.mekong.sales.security.CurrentActor;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;

public class VinReservationListRequest {
    @Min(1) private int page = 1;
    @Min(1) @Max(100) private int pageSize = 20;
    @Pattern(regexp = "^(createdAt|expiresAt),(asc|desc)$")
    private String sort = "createdAt,desc";
    private VinReservationStatus status;
    private VinHoldType holdType;
    @Pattern(regexp = CreateVinReservationRequest.VIN_PATTERN)
    private String vin;
    private UUID leadId, quotationId, salesStaffId;
    private Boolean expired;

    public int getPage() { return page; }
    public void setPage(int value) { page = value; }
    public int getPageSize() { return pageSize; }
    public void setPageSize(int value) { pageSize = value; }
    public String getSort() { return sort; }
    public void setSort(String value) { sort = value; }
    public VinReservationStatus getStatus() { return status; }
    public void setStatus(VinReservationStatus value) { status = value; }
    public VinHoldType getHoldType() { return holdType; }
    public void setHoldType(VinHoldType value) { holdType = value; }
    public String getVin() { return vin; }
    public void setVin(String value) { vin = CreateVinReservationRequest.normalizeVin(value); }
    public UUID getLeadId() { return leadId; }
    public void setLeadId(String value) { leadId = CurrentActor.parseUserId(value); }
    public UUID getQuotationId() { return quotationId; }
    public void setQuotationId(String value) { quotationId = CurrentActor.parseUserId(value); }
    public UUID getSalesStaffId() { return salesStaffId; }
    public void setSalesStaffId(String value) { salesStaffId = CurrentActor.parseUserId(value); }
    public Boolean getExpired() { return expired; }
    public void setExpired(String value) {
        if (!"true".equals(value) && !"false".equals(value)) throw new IllegalArgumentException("Expected true or false");
        expired = Boolean.valueOf(value);
    }

    public PageRequest pageable() {
        String[] parts = sort.split(",");
        return PageRequest.of(page - 1, pageSize, Sort.by(Sort.Direction.fromString(parts[1]), parts[0]).and(Sort.by("id")));
    }
}
