package com.mekong.sales.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.validation.constraints.Email;
import com.mekong.sales.entity.PreferredContactMethod;
import com.fasterxml.jackson.databind.JsonNode;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

/** Only writable Customer fields. No generated toString containing personal data. */
public abstract class CustomerFields {
    private String fullName;
    private String phone;
    private String email;
    private String identityNumber;
    private String address;
    private PreferredContactMethod preferredContactMethod;
    private boolean consentMarketing;
    private final Set<String> providedFields = new HashSet<>();

    @Size(max = 160)
    public String getFullName() { return fullName; }
    public void setFullName(String value) {
        providedFields.add("fullName");
        fullName = value == null ? null : checked(value.strip());
    }

    @Size(max = 20)
    @Pattern(regexp = "^\\+?[0-9]{9,15}$", message = "must contain 9 to 15 digits with an optional leading +")
    public String getPhone() { return phone; }
    public void setPhone(String value) {
        providedFields.add("phone");
        phone = value == null ? null : checked(value.strip());
    }

    @Email
    @Size(max = 128)
    public String getEmail() { return email; }
    public void setEmail(String value) {
        providedFields.add("email");
        String normalized = optional(value);
        email = normalized == null ? null : normalized.toLowerCase(Locale.ROOT);
    }

    @Size(max = 32)
    public String getIdentityNumber() { return identityNumber; }
    public void setIdentityNumber(String value) {
        providedFields.add("identityNumber");
        identityNumber = optional(value);
    }

    @Size(max = 500)
    public String getAddress() { return address; }
    public void setAddress(String value) {
        providedFields.add("address");
        address = optional(value);
    }

    public PreferredContactMethod getPreferredContactMethod() { return preferredContactMethod; }
    public void setPreferredContactMethod(JsonNode value) {
        if (value == null || !value.isTextual()) throw new IllegalArgumentException("Invalid contact method");
        preferredContactMethod = PreferredContactMethod.valueOf(value.textValue());
        providedFields.add("preferredContactMethod");
    }

    public boolean isConsentMarketing() { return consentMarketing; }
    public void setConsentMarketing(JsonNode value) {
        if (value == null || !value.isBoolean()) throw new IllegalArgumentException("Expected boolean consent");
        consentMarketing = value.booleanValue();
        providedFields.add("consentMarketing");
    }

    @JsonIgnore
    public boolean hasField(String field) { return providedFields.contains(field); }

    @JsonAnySetter
    public void rejectUnknownField(String field, Object value) {
        throw new IllegalArgumentException("Unsupported Customer field");
    }

    private static String checked(String value) {
        if (value.indexOf(0) >= 0) throw new IllegalArgumentException("Invalid text value");
        return value;
    }

    private static String optional(String value) {
        return value == null || value.isBlank() ? null : checked(value.strip());
    }
}
