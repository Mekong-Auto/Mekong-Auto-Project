package com.mekong.sales.dto.request;

import com.mekong.sales.entity.HandoverStatus;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import java.util.UUID;

public record HandoverListRequest(@Min(1) Integer page, @Min(1) @Max(100) Integer pageSize,
        UUID contractId, @Pattern(regexp = "[A-HJ-NPR-Z0-9]{17}") String vin, HandoverStatus status) {
    public int pageNumber() { return page == null ? 1 : page; }
    public int size() { return pageSize == null ? 20 : pageSize; }
}
