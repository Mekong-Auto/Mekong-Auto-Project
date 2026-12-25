package com.mekong.sales.dto.request;

import com.mekong.sales.exception.CustomerTestDriveRequestException;
import com.mekong.sales.service.CustomerTestDriveRequestService;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.format.ResolverStyle;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class CreateCustomerTestDriveRequest {
    private static final DateTimeFormatter STRICT_DATE =
            DateTimeFormatter.ofPattern("uuuu-MM-dd").withResolverStyle(ResolverStyle.STRICT);
    private static final Pattern TIME_SLOT_PATTERN =
            Pattern.compile("^\\s*(\\d{1,2}):(\\d{2})\\s*[\\u2013-]\\s*(\\d{1,2}):(\\d{2})\\s*$");

    @NotBlank(message = "fullName is required")
    @Size(max = 160)
    private String fullName;

    @NotBlank(message = "phone is required")
    @Size(max = 20)
    private String phone;

    @Size(max = 128)
    private String email;

    @NotBlank(message = "modelCode is required")
    @Size(max = 64)
    private String modelCode;

    @Size(max = 64)
    private String trimId;

    @Size(max = 160)
    private String trimName;

    @NotBlank(message = "date is required")
    private String date;

    @NotBlank(message = "timeSlot is required")
    private String timeSlot;

    @NotBlank(message = "location is required")
    @Size(max = 255)
    private String location;

    @Size(max = 1000)
    private String note;

    public String getFullName() { return fullName; }
    public void setFullName(String fullName) { this.fullName = fullName; }

    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }

    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }

    public String getModelCode() { return modelCode; }
    public void setModelCode(String modelCode) { this.modelCode = modelCode; }

    public String getTrimId() { return trimId; }
    public void setTrimId(String trimId) { this.trimId = trimId; }

    public String getTrimName() { return trimName; }
    public void setTrimName(String trimName) { this.trimName = trimName; }

    public String getDate() { return date; }
    public void setDate(String date) { this.date = date; }

    public String getTimeSlot() { return timeSlot; }
    public void setTimeSlot(String timeSlot) { this.timeSlot = timeSlot; }

    public String getLocation() { return location; }
    public void setLocation(String location) { this.location = location; }

    public String getNote() { return note; }
    public void setNote(String note) { this.note = note; }

    public CustomerTestDriveRequestService.CreateCommand toCommand() {
        LocalDate localDate = parseDate(date);
        LocalTime[] slot = parseTimeSlot(timeSlot);
        OffsetDateTime preferredStartAt = ZonedDateTime.of(localDate, slot[0], CustomerTestDriveRequestService.HO_CHI_MINH_ZONE)
                .toOffsetDateTime()
                .withOffsetSameInstant(ZoneOffset.UTC);
        OffsetDateTime preferredEndAt = ZonedDateTime.of(localDate, slot[1], CustomerTestDriveRequestService.HO_CHI_MINH_ZONE)
                .toOffsetDateTime()
                .withOffsetSameInstant(ZoneOffset.UTC);
        return new CustomerTestDriveRequestService.CreateCommand(
                fullName,
                phone,
                email,
                modelCode,
                trimId,
                trimName,
                preferredStartAt,
                preferredEndAt,
                location,
                note);
    }

    private static LocalDate parseDate(String rawDate) {
        if (rawDate == null || rawDate.isBlank()) {
            throw new CustomerTestDriveRequestException(400, "INVALID_DATE");
        }
        try {
            return LocalDate.parse(rawDate.trim(), STRICT_DATE);
        } catch (DateTimeParseException ex) {
            throw new CustomerTestDriveRequestException(400, "INVALID_DATE");
        }
    }

    private static LocalTime[] parseTimeSlot(String rawTimeSlot) {
        if (rawTimeSlot == null || rawTimeSlot.isBlank()) {
            throw new CustomerTestDriveRequestException(400, "INVALID_TIME_SLOT");
        }
        Matcher matcher = TIME_SLOT_PATTERN.matcher(rawTimeSlot);
        if (!matcher.matches()) {
            throw new CustomerTestDriveRequestException(400, "INVALID_TIME_SLOT");
        }
        try {
            LocalTime start = LocalTime.of(Integer.parseInt(matcher.group(1)), Integer.parseInt(matcher.group(2)));
            LocalTime end = LocalTime.of(Integer.parseInt(matcher.group(3)), Integer.parseInt(matcher.group(4)));
            return new LocalTime[]{start, end};
        } catch (RuntimeException ex) {
            throw new CustomerTestDriveRequestException(400, "INVALID_TIME_SLOT");
        }
    }
}
