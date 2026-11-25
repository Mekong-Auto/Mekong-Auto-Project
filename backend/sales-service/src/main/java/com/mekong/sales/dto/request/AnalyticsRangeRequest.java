package com.mekong.sales.dto.request;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotNull;
import java.time.Duration;
import java.time.OffsetDateTime;

public class AnalyticsRangeRequest {
    private static final Duration MAX_RANGE = Duration.ofDays(366);

    @NotNull(message = "from is required")
    private OffsetDateTime from;

    @NotNull(message = "to is required")
    private OffsetDateTime to;

    public OffsetDateTime getFrom() {
        return from;
    }

    public void setFrom(String value) {
        this.from = value == null || value.isBlank() ? null : OffsetDateTime.parse(value.strip());
    }

    public OffsetDateTime getTo() {
        return to;
    }

    public void setTo(String value) {
        this.to = value == null || value.isBlank() ? null : OffsetDateTime.parse(value.strip());
    }

    @AssertTrue(message = "from must be before to")
    public boolean isRangeValid() {
        return from == null || to == null || from.isBefore(to);
    }

    @AssertTrue(message = "Date range must not exceed 366 days")
    public boolean isMaxRangeValid() {
        if (from == null || to == null || !from.isBefore(to)) {
            return true;
        }
        return Duration.between(from, to).compareTo(MAX_RANGE) <= 0;
    }
}
