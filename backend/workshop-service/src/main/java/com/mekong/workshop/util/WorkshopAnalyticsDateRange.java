package com.mekong.workshop.util;

import com.mekong.workshop.exception.BusinessException;
import org.springframework.http.HttpStatus;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;

public final class WorkshopAnalyticsDateRange {

    public static final ZoneId VIETNAM_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private WorkshopAnalyticsDateRange() {
    }

    public static ResolvedRange resolveDefaulted(
            String fromRaw, String toRaw, OffsetDateTime now, int defaultDays) {
        boolean fromBlank = fromRaw == null || fromRaw.isBlank();
        boolean toBlank = toRaw == null || toRaw.isBlank();

        OffsetDateTime fromOffset;
        OffsetDateTime toOffset;
        boolean toDateOnly = false;

        if (fromBlank && toBlank) {
            toOffset = now;
            fromOffset = now.minusDays(defaultDays);
        } else if (!fromBlank && toBlank) {
            fromOffset = parseParam(fromRaw, false).value();
            toOffset = now;
        } else if (fromBlank) {
            ParsedDate parsedTo = parseParam(toRaw, true);
            toOffset = parsedTo.value();
            toDateOnly = parsedTo.dateOnly();
            fromOffset = toOffset.minusDays(defaultDays);
        } else {
            fromOffset = parseParam(fromRaw, false).value();
            ParsedDate parsedTo = parseParam(toRaw, true);
            toOffset = parsedTo.value();
            toDateOnly = parsedTo.dateOnly();
        }

        if (fromOffset.isAfter(toOffset)) {
            throw new BusinessException(
                    HttpStatus.BAD_REQUEST,
                    "INVALID_DATE_RANGE",
                    "Tham số fromDate phải nhỏ hơn hoặc bằng toDate.");
        }

        LocalDateTime fromLocal = fromOffset.toLocalDateTime();
        LocalDateTime toLocalExclusive = toDateOnly
                ? toOffset.toLocalDate().plusDays(1).atStartOfDay()
                : toOffset.toLocalDateTime().plusNanos(1_000_000L);

        return new ResolvedRange(fromOffset, toOffset, fromLocal, toLocalExclusive);
    }

    public static OptionalRange resolveOptional(String fromRaw, String toRaw) {
        boolean fromBlank = fromRaw == null || fromRaw.isBlank();
        boolean toBlank = toRaw == null || toRaw.isBlank();
        if (fromBlank && toBlank) {
            return new OptionalRange(null, null, null);
        }

        OffsetDateTime fromOffset = fromBlank ? null : parseParam(fromRaw, false).value();
        OffsetDateTime toOffset = null;
        OffsetDateTime toExclusive = null;
        if (!toBlank) {
            ParsedDate parsedTo = parseParam(toRaw, true);
            toOffset = parsedTo.value();
            toExclusive = parsedTo.dateOnly()
                    ? toOffset.toLocalDate().plusDays(1).atStartOfDay(VIETNAM_ZONE).toOffsetDateTime()
                    : toOffset.plusNanos(1_000_000L);
        }

        if (fromOffset != null && toOffset != null && fromOffset.isAfter(toOffset)) {
            throw new BusinessException(
                    HttpStatus.BAD_REQUEST,
                    "INVALID_DATE_RANGE",
                    "Tham số fromDate phải nhỏ hơn hoặc bằng toDate.");
        }
        return new OptionalRange(fromOffset, toOffset, toExclusive);
    }

    private static ParsedDate parseParam(String raw, boolean endOfDay) {
        String trimmed = raw.trim();
        try {
            if (trimmed.length() == 10) {
                LocalDate date = LocalDate.parse(trimmed);
                LocalTime time = endOfDay ? LocalTime.of(23, 59, 59) : LocalTime.MIN;
                return new ParsedDate(date.atTime(time).atZone(VIETNAM_ZONE).toOffsetDateTime(), true);
            }
            try {
                OffsetDateTime parsed = OffsetDateTime.parse(trimmed)
                        .atZoneSameInstant(VIETNAM_ZONE).toOffsetDateTime();
                return new ParsedDate(parsed, false);
            } catch (DateTimeParseException ignored) {
                LocalDateTime local = LocalDateTime.parse(trimmed);
                return new ParsedDate(local.atZone(VIETNAM_ZONE).toOffsetDateTime(), false);
            }
        } catch (DateTimeParseException exception) {
            throw new BusinessException(
                    HttpStatus.BAD_REQUEST,
                    "INVALID_DATE_FORMAT",
                    "Tham số ngày phải theo định dạng ISO-8601 (ví dụ 2026-12-01 hoặc 2026-12-01T00:00:00+07:00).");
        }
    }

    private record ParsedDate(OffsetDateTime value, boolean dateOnly) {
    }

    public record ResolvedRange(
            OffsetDateTime fromOffset,
            OffsetDateTime toOffset,
            LocalDateTime fromLocal,
            LocalDateTime toLocalExclusive) {
    }

    public record OptionalRange(
            OffsetDateTime fromOffset,
            OffsetDateTime toOffset,
            OffsetDateTime toExclusive) {
        public boolean isFiltered() {
            return fromOffset != null || toOffset != null;
        }
    }
}
