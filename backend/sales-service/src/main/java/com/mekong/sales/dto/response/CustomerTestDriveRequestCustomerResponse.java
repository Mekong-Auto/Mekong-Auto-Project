package com.mekong.sales.dto.response;

import com.mekong.sales.entity.CustomerTestDriveRequestStatus;
import com.mekong.sales.entity.TestDriveStatus;
import com.mekong.sales.service.CustomerTestDriveRequestService;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.UUID;

public record CustomerTestDriveRequestCustomerResponse(
        UUID id,
        String requestCode,
        String contactFullName,
        String contactPhone,
        String contactEmail,
        String modelCode,
        String trimId,
        String trimName,
        OffsetDateTime preferredStartAt,
        OffsetDateTime preferredEndAt,
        String location,
        String note,
        CustomerTestDriveRequestStatus status,
        String rejectionReason,
        String cancellationReason,
        ConfirmedAppointmentSummary confirmedAppointment,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt) {

    public record ConfirmedAppointmentSummary(
            TestDriveStatus status,
            OffsetDateTime appointmentDate,
            String vin) { }

    public static CustomerTestDriveRequestCustomerResponse from(CustomerTestDriveRequestService.RequestResponse source) {
        ConfirmedAppointmentSummary confirmed = source.appointmentStatus() == null && source.appointmentDate() == null
                ? null
                : new ConfirmedAppointmentSummary(
                        source.appointmentStatus(),
                        utc(source.appointmentDate()),
                        source.appointmentVin());
        return new CustomerTestDriveRequestCustomerResponse(
                source.requestId(),
                source.requestCode(),
                source.contactFullName(),
                source.contactPhone(),
                source.contactEmail(),
                source.modelCode(),
                source.trimId(),
                source.trimName(),
                utc(source.preferredStartAt()),
                utc(source.preferredEndAt()),
                source.location(),
                source.notes(),
                source.status(),
                source.rejectionReason(),
                source.cancellationReason(),
                confirmed,
                utc(source.createdAt()),
                utc(source.updatedAt()));
    }

    private static OffsetDateTime utc(OffsetDateTime value) {
        return value == null ? null : value.withOffsetSameInstant(ZoneOffset.UTC);
    }

    @Override
    public String toString() {
        return "CustomerTestDriveRequestCustomerResponse";
    }
}
