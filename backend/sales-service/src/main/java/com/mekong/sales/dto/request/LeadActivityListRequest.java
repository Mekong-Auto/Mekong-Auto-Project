package com.mekong.sales.dto.request;

import com.mekong.sales.entity.LeadActivityType;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.time.OffsetDateTime;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;

public class LeadActivityListRequest {
    @Min(1) private int page = 1;
    @Min(1) @Max(100) private int pageSize = 20;
    private LeadActivityType activityType;
    private OffsetDateTime from;
    private OffsetDateTime to;

    public int getPage() { return page; }
    public void setPage(int value) { page = value; }
    public int getPageSize() { return pageSize; }
    public void setPageSize(int value) { pageSize = value; }
    public LeadActivityType getActivityType() { return activityType; }
    public void setActivityType(LeadActivityType value) { activityType = value; }
    public OffsetDateTime getFrom() { return from; }
    public void setFrom(String value) { from = OffsetDateTime.parse(value); }
    public OffsetDateTime getTo() { return to; }
    public void setTo(String value) { to = OffsetDateTime.parse(value); }

    @AssertTrue(message = "from must precede to")
    public boolean isRangeValid() { return from == null || to == null || from.isBefore(to); }

    public PageRequest pageable() {
        return PageRequest.of(page - 1, pageSize, Sort.by(Sort.Order.desc("occurredAt"), Sort.Order.asc("id")));
    }
}
