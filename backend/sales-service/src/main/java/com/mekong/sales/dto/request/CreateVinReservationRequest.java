package com.mekong.sales.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.databind.JsonNode;
import com.mekong.sales.entity.VinHoldType;
import com.mekong.sales.security.CurrentActor;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.util.Locale;
import java.util.UUID;

public class CreateVinReservationRequest {
    public static final String VIN_PATTERN = "^(MR2|MR0|RKL|RL4|JTN|MHF)[A-HJ-NPR-Z0-9]{14}$";

    private UUID leadId;
    private UUID quotationId;
    private String vin;
    private String note;
    private VinHoldType holdType = VinHoldType.STOCK_HOLD;

    @NotNull public UUID getLeadId() { return leadId; }
    public void setLeadId(String value) { leadId = value == null ? null : CurrentActor.parseUserId(value); }
    @NotNull public UUID getQuotationId() { return quotationId; }
    public void setQuotationId(String value) { quotationId = value == null ? null : CurrentActor.parseUserId(value); }
    @NotNull @Pattern(regexp = VIN_PATTERN)
    public String getVin() { return vin; }
    public void setVin(String value) { vin = normalizeVin(value); }
    @jakarta.validation.constraints.Size(max = 500)
    public String getNote() { return note; }
    public void setNote(JsonNode value) {
        if (value == null || value.isNull()) {
            note = null;
        } else {
            if (!value.isTextual() || value.textValue().indexOf(0) >= 0) {
                throw new IllegalArgumentException("Invalid note");
            }
            note = value.textValue().isBlank() ? null : value.textValue().strip();
        }
    }
    public VinHoldType getHoldType() { return holdType; }
    public void setHoldType(JsonNode value) {
        if (value == null || !value.isTextual()) throw new IllegalArgumentException("Invalid holdType");
        holdType = VinHoldType.valueOf(value.textValue());
    }
    static String normalizeVin(String value) {
        return value == null ? null : value.strip().toUpperCase(Locale.ROOT);
    }
    @JsonAnySetter
    public void rejectUnknown(String name, Object value) { throw new IllegalArgumentException("Unsupported reservation field"); }
}
