package com.mekong.sales.dto.request;

import com.mekong.sales.security.CurrentActor;
import jakarta.validation.constraints.NotNull;
import java.time.OffsetDateTime;
import java.util.UUID;

public class CreateTestDriveRequest extends TestDriveFields {
    private UUID leadId;
    @NotNull public UUID getLeadId() { return leadId; }
    public void setLeadId(String value) { leadId = value == null ? null : CurrentActor.parseUserId(value); }
    @Override @NotNull public String getVin() { return super.getVin(); }
    @Override @NotNull public OffsetDateTime getAppointmentDate() { return super.getAppointmentDate(); }
    @Override @NotNull public String getLicenseImageUrl() { return super.getLicenseImageUrl(); }
}
