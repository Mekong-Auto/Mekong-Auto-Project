package com.mekong.sales.client;

import java.time.OffsetDateTime;
import java.util.UUID;

/**
 * Proposed technical ACK returned by Workshop PUT /api/v1/services/pre-delivery-accessories/{salesRequestId}.
 * <p>
 * Exact JSON/envelope of the PUT ACK is not yet finalized in the bilateral contract;
 * fields here represent the proposed minimum contract awaiting Workshop confirmation.
 * Receiving an ACK never implies CONFIRMED/COMPLETED and never opens the handover gate.
 */
public record WorkshopSubmitAck(
        UUID salesRequestId,
        int requestVersion,
        String workItemsHash,
        UUID contractId,
        String vin,
        Long eventSequence,
        String confirmationStatus,
        String executionStatus,
        OffsetDateTime acknowledgedAt
) {
}
