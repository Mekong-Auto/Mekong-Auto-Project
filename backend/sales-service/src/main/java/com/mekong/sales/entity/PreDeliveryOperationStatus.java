package com.mekong.sales.entity;

public enum PreDeliveryOperationStatus {
    PENDING_DISPATCH,
    SUCCEEDED,
    FAILED_RETRYABLE,
    FAILED_TERMINAL,
    SUPERSEDED
}
