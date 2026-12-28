package com.mekong.sales.dto.request;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.service.CustomerTestDriveRequestService;
import jakarta.validation.constraints.AssertTrue;
import java.util.UUID;

public class ConfirmCustomerTestDriveRequest extends TestDriveFields {
    private UUID existingAppointmentId;
    private UUID leadId;

    public UUID getExistingAppointmentId() {
        return existingAppointmentId;
    }

    public void setExistingAppointmentId(String value) {
        this.existingAppointmentId = value == null ? null : CurrentActor.parseUserId(value);
    }

    public UUID getLeadId() {
        return leadId;
    }

    public void setLeadId(String value) {
        this.leadId = value == null ? null : CurrentActor.parseUserId(value);
    }

    @AssertTrue(message = "must specify either existingAppointmentId or complete new appointment fields")
    @JsonIgnore
    public boolean isConfirmModeValid() {
        if (existingAppointmentId != null) {
            return leadId == null
                    && !hasField("vin")
                    && !hasField("appointmentDate")
                    && !hasField("licenseImageUrl");
        }
        return leadId != null
                && getVin() != null
                && getAppointmentDate() != null
                && getLicenseImageUrl() != null
                && !getLicenseImageUrl().isEmpty();
    }

    public CustomerTestDriveRequestService.ConfirmCommand toCommand() {
        return new CustomerTestDriveRequestService.ConfirmCommand(
                existingAppointmentId,
                leadId,
                getVin(),
                getAppointmentDate(),
                getLicenseImageUrl());
    }
}
