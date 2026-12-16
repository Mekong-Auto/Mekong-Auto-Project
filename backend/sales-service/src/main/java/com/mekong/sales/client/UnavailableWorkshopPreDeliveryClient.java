package com.mekong.sales.client;

import com.mekong.sales.exception.PreDeliveryAccessoryException;
import java.util.UUID;

/**
 * Fail-closed adapter used when Workshop pre-delivery HTTP integration is not configured or unconfirmed.
 * Never returns synthetic CONFIRMED/COMPLETED outcomes.
 */
public final class UnavailableWorkshopPreDeliveryClient implements WorkshopPreDeliveryClient {
    @Override
    public WorkshopSummarySnapshot putRequest(
            UUID salesRequestId,
            UUID operationId,
            WorkshopPutAccessoryPayload payload) {
        throw new PreDeliveryAccessoryException(503, "WORKSHOP_SERVICE_UNAVAILABLE");
    }

    @Override
    public WorkshopSummarySnapshot getSummary(UUID salesRequestId) {
        throw new PreDeliveryAccessoryException(503, "WORKSHOP_SERVICE_UNAVAILABLE");
    }

    @Override
    public WorkshopSummarySnapshot requestCancel(
            UUID salesRequestId,
            UUID operationId,
            WorkshopCancelAccessoryPayload payload) {
        throw new PreDeliveryAccessoryException(503, "WORKSHOP_SERVICE_UNAVAILABLE");
    }
}
