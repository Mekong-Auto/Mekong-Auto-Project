package com.mekong.sales.dto.request;

import com.mekong.sales.entity.TestDriveStatus;
import com.mekong.sales.security.CurrentActor;
import jakarta.validation.constraints.*;
import java.time.OffsetDateTime;
import java.util.Locale;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;

public class TestDriveListRequest {
    @Min(1) private int page = 1;
    @Min(1) @Max(100) private int pageSize = 20;
    @Pattern(regexp = "^appointmentDate,(asc|desc)$") private String sort = "appointmentDate,desc";
    private TestDriveStatus status;
    private UUID leadId, customerId, salesStaffId;
    private boolean staffProvided;
    @Size(min = 17, max = 17) @Pattern(regexp = "^[A-HJ-NPR-Z0-9]{17}$") private String vin;
    private OffsetDateTime from, to;
    public int getPage() { return page; } public void setPage(int value) { page = value; }
    public int getPageSize() { return pageSize; } public void setPageSize(int value) { pageSize = value; }
    public String getSort() { return sort; } public void setSort(String value) { sort = value; }
    public TestDriveStatus getStatus() { return status; } public void setStatus(TestDriveStatus value) { status = value; }
    public UUID getLeadId() { return leadId; } public void setLeadId(String value) { leadId = CurrentActor.parseUserId(value); }
    public UUID getCustomerId() { return customerId; } public void setCustomerId(String value) { customerId = CurrentActor.parseUserId(value); }
    public UUID getSalesStaffId() { return salesStaffId; }
    public void setSalesStaffId(String value) { staffProvided = true; salesStaffId = CurrentActor.parseUserId(value); }
    public boolean isStaffProvided() { return staffProvided; }
    public String getVin() { return vin; } public void setVin(String value) { vin = value.strip().toUpperCase(Locale.ROOT); }
    public OffsetDateTime getFrom() { return from; } public void setFrom(String value) { from = OffsetDateTime.parse(value); }
    public OffsetDateTime getTo() { return to; } public void setTo(String value) { to = OffsetDateTime.parse(value); }
    @AssertTrue(message = "from must be before to")
    public boolean isRangeValid() { return from == null || to == null || from.isBefore(to); }
    public PageRequest pageable() {
        return PageRequest.of(page - 1, pageSize, Sort.by(Sort.Direction.fromString(sort.split(",")[1]), "appointmentDate").and(Sort.by("id")));
    }
}
