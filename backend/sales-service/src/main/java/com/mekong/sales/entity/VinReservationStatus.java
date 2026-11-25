package com.mekong.sales.entity;

public enum VinReservationStatus {
    PENDING_DEPOSIT, LOCKED, EXPIRED, CANCELLED, CONVERTED_CONTRACT;

    public boolean isActive() {
        return this == PENDING_DEPOSIT || this == LOCKED;
    }
}
