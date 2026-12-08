package com.mekong.sales.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.net.URI;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

public abstract class TestDriveFields {
    private final Set<String> fields = new HashSet<>();
    private String vin;
    private OffsetDateTime appointmentDate;
    private String licenseImageUrl;
    @Size(min = 17, max = 17) @Pattern(regexp = "^(MR2|MR0|RKL|RL4|JTN|MHF)[A-HJ-NPR-Z0-9]{14}$")
    public String getVin() { return vin; }
    public void setVin(String value) {
        if (value == null) throw new IllegalArgumentException("vin must not be null");
        fields.add("vin"); vin = value.strip().toUpperCase(Locale.ROOT);
    }
    public OffsetDateTime getAppointmentDate() { return appointmentDate; }
    public void setAppointmentDate(OffsetDateTime value) {
        if (value == null) throw new IllegalArgumentException("appointmentDate must not be null");
        fields.add("appointmentDate");
        appointmentDate = value.withOffsetSameInstant(ZoneOffset.UTC).truncatedTo(ChronoUnit.MICROS);
    }
    @Size(max = 1000)
    public String getLicenseImageUrl() { return licenseImageUrl; }
    public void setLicenseImageUrl(String value) {
        if (value == null) throw new IllegalArgumentException("licenseImageUrl must not be null");
        fields.add("licenseImageUrl"); licenseImageUrl = value.strip();
    }
    @AssertTrue(message = "must be a valid http or https URL") @JsonIgnore
    public boolean isLicenseImageUrlValid() {
        if (!hasField("licenseImageUrl")) return true;
        try {
            URI uri = URI.create(licenseImageUrl);
            return ("http".equalsIgnoreCase(uri.getScheme()) || "https".equalsIgnoreCase(uri.getScheme()))
                    && uri.getHost() != null && uri.getUserInfo() == null;
        } catch (IllegalArgumentException exception) { return false; }
    }
    @JsonIgnore public boolean hasField(String name) { return fields.contains(name); }
    @JsonAnySetter public void rejectUnknown(String name, Object value) {
        throw new IllegalArgumentException("Unsupported test drive field");
    }
}
