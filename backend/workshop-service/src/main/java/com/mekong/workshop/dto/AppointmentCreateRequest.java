package com.mekong.workshop.dto;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

public record AppointmentCreateRequest(
        @NotBlank @Size(min = 17, max = 17) String vin,
        UUID customerId,
        @NotNull LocalDateTime appointmentDate,
        @PositiveOrZero Integer mileageMilestone,
        @NotBlank String serviceType,
        String note,
        String licensePlate,
        @Size(max = 20) List<@Valid AppointmentItemRequest> items,
        AppointmentRequestMode requestMode,
        String inspectionPackageCode,
        @Size(max = 20) List<String> systemCodes) {

    public AppointmentCreateRequest(String vin, UUID customerId, LocalDateTime appointmentDate,
                                    Integer mileageMilestone, String serviceType, String note,
                                    String licensePlate, List<AppointmentItemRequest> items) {
        this(vin, customerId, appointmentDate, mileageMilestone, serviceType, note,
                licensePlate, items, null, null, null);
    }

    public AppointmentCreateRequest(String vin, UUID customerId, LocalDateTime appointmentDate,
                                    Integer mileageMilestone, String serviceType, String note,
                                    String licensePlate, List<AppointmentItemRequest> items,
                                    AppointmentRequestMode requestMode) {
        this(vin, customerId, appointmentDate, mileageMilestone, serviceType, note,
                licensePlate, items, requestMode, null, null);
    }
}
