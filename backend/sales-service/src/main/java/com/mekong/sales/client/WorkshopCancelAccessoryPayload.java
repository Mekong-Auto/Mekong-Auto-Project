package com.mekong.sales.client;

/**
 * Payload sent by Sales to Workshop POST /pre-delivery-accessories/{salesRequestId}/cancel.
 * Wire contract remains subject to Workshop confirmation.
 */
public record WorkshopCancelAccessoryPayload(
        int requestVersion,
        String reason
) {
}
