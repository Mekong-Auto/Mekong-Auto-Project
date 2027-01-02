package com.mekong.sales.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.databind.JsonNode;
import com.mekong.sales.entity.HandoverStatus;
import com.mekong.sales.entity.VehicleHandover;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.UUID;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record HandoverResponse(UUID id, UUID contractId, String vin, UUID salesStaffId, HandoverStatus status,
        OffsetDateTime handoverDate, Integer odometerReading, JsonNode checklistResult,
        HandoverSignedDocumentResponse latestSignedDocument,
        OffsetDateTime createdAt, OffsetDateTime updatedAt) {
    public static HandoverResponse from(VehicleHandover row, boolean customerView, HandoverSignedDocumentResponse document) {
        var details = row.details();
        if (customerView) {
            return new HandoverResponse(row.getId(), null, row.getVin(), null, row.getStatus(),
                    details.handoverDate(), null, null, document, null, null);
        }
        return new HandoverResponse(row.getId(), row.getContractId(), row.getVin(), row.getSalesStaffId(), row.getStatus(),
                details.handoverDate(), details.odometerReading(), details.checklistResult(), document,
                utc(row.getCreatedAt()), utc(row.getUpdatedAt()));
    }

    private static OffsetDateTime utc(OffsetDateTime value) {
        return value == null ? null : value.withOffsetSameInstant(ZoneOffset.UTC);
    }
}
