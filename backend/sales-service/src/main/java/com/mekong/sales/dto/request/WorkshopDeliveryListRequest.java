package com.mekong.sales.dto.request;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import java.time.OffsetDateTime;
import java.util.Locale;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;

public class WorkshopDeliveryListRequest {
    public static final String VIN_PATTERN = "[A-HJ-NPR-Z0-9]{17}";

    @Min(1)
    private Integer page = 1;

    @Min(1)
    @Max(100)
    private Integer pageSize = 20;

    @Pattern(regexp = VIN_PATTERN)
    private String vin;

    private OffsetDateTime updatedFrom;
    private OffsetDateTime updatedTo;

    public Integer getPage() {
        return page;
    }

    public void setPage(Integer page) {
        this.page = page;
    }

    public Integer getPageSize() {
        return pageSize;
    }

    public void setPageSize(Integer pageSize) {
        this.pageSize = pageSize;
    }

    public String getVin() {
        return vin;
    }

    public void setVin(String value) {
        if (value == null || value.isBlank()) {
            this.vin = null;
        } else {
            this.vin = value.strip().toUpperCase(Locale.ROOT);
        }
    }

    public OffsetDateTime getUpdatedFrom() {
        return updatedFrom;
    }

    public void setUpdatedFrom(String value) {
        if (value == null || value.isBlank()) {
            this.updatedFrom = null;
        } else {
            this.updatedFrom = OffsetDateTime.parse(value.strip());
        }
    }

    public OffsetDateTime getUpdatedTo() {
        return updatedTo;
    }

    public void setUpdatedTo(String value) {
        if (value == null || value.isBlank()) {
            this.updatedTo = null;
        } else {
            this.updatedTo = OffsetDateTime.parse(value.strip());
        }
    }

    @AssertTrue(message = "updatedFrom must be before updatedTo")
    public boolean isRangeValid() {
        return updatedFrom == null || updatedTo == null || updatedFrom.isBefore(updatedTo);
    }

    public int pageNumber() {
        return page == null ? 1 : page;
    }

    public int size() {
        return pageSize == null ? 20 : pageSize;
    }

    public PageRequest pageable() {
        return PageRequest.of(
                pageNumber() - 1,
                size(),
                Sort.by(Sort.Order.asc("updatedAt"), Sort.Order.asc("id")));
    }
}
