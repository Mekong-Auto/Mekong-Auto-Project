package com.mekong.sales.dto.response;

import com.mekong.sales.entity.CustomerTestDriveRequestStatus;
import com.mekong.sales.entity.TestDriveStatus;
import com.mekong.sales.service.CustomerTestDriveRequestService;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.UUID;

public record CustomerTestDriveRequestSalesResponse(
        UUID id,
        String requestCode,
        UUID customerUserId,
        UUID customerId,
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
        UUID assignedSalesStaffId,
        UUID assignedBy,
        OffsetDateTime assignedAt,
        UUID handledBy,
        OffsetDateTime handledAt,
        String rejectionReason,
        String cancellationReason,
        UUID appointmentId,
        TestDriveStatus appointmentStatus,
        OffsetDateTime appointmentDate,
        String appointmentVin,
        UUID appointmentSalesStaffId,
        long version,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt) {

    public static CustomerTestDriveRequestSalesResponse from(CustomerTestDriveRequestService.RequestResponse source) {
        return new CustomerTestDriveRequestSalesResponse(
                source.requestId(),
                source.requestCode(),
                source.customerUserId(),
                source.customerId(),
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
                source.assignedSalesStaffId(),
                source.assignedBy(),
                utc(source.assignedAt()),
                source.handledBy(),
                utc(source.handledAt()),
                source.rejectionReason(),
                source.cancellationReason(),
                source.appointmentId(),
                source.appointmentStatus(),
                utc(source.appointmentDate()),
                source.appointmentVin(),
                source.appointmentSalesStaffId(),
                source.version(),
                utc(source.createdAt()),
                utc(source.updatedAt()));
    }

    private static OffsetDateTime utc(OffsetDateTime value) {
        return value == null ? null : value.withOffsetSameInstant(ZoneOffset.UTC);
    }

    @Override
    public String toString() {
        return "CustomerTestDriveRequestSalesResponse";
    }
}
