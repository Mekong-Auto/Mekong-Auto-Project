package com.mekong.sales.dto.response;

import com.mekong.sales.entity.TestDriveStatus;
import java.time.OffsetDateTime;
import java.util.UUID;

public record TestDriveResponse(UUID id, UUID leadId, UUID customerId, TestDriveCustomerSummary customer,
        UUID salesStaffId, String vin, OffsetDateTime appointmentDate, String licenseImageUrl,
        TestDriveStatus status, String feedbackNotes, OffsetDateTime endAt, OffsetDateTime createdAt,
        Integer modelId, String modelName, Integer variantId, String variantName) {
    @Override public String toString() { return "TestDriveResponse"; }
}
