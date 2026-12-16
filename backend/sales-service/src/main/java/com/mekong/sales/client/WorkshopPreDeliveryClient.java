package com.mekong.sales.client;

import java.util.UUID;

/**
 * Outbound port for Sales -> Workshop pre-delivery accessory integration.
 * Implementations must run outside DB transactions and return unavailable when not configured.
 */
public interface WorkshopPreDeliveryClient {
    WorkshopSummarySnapshot putRequest(UUID salesRequestId, UUID operationId, WorkshopPutAccessoryPayload payload);

    WorkshopSummarySnapshot getSummary(UUID salesRequestId);

    WorkshopSummarySnapshot requestCancel(UUID salesRequestId, UUID operationId, WorkshopCancelAccessoryPayload payload);
}
