package com.mekong.parts.dto;

import java.util.UUID;

/** Read-only B8 projection. No prices or employee data. */
public record ReservationPartResponse(
        UUID itemId, UUID jobCardId, UUID quotationId, int quotationVersion,
        UUID partId, String partNumber, String partName,
        int quantityRequested, int quantityIssued, Status status) {

    public enum Status {
        RESERVED, PARTIALLY_ISSUED, ISSUED, RELEASED, RETURNED
    }
}
