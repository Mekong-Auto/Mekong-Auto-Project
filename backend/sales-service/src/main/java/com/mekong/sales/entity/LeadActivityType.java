package com.mekong.sales.entity;

public enum LeadActivityType {
    CALL, EMAIL, MEETING, CONSULTATION, TEST_DRIVE, NOTE, FOLLOW_UP, STATUS_CHANGE;

    public boolean isDirectContact() {
        return switch (this) {
            case CALL, EMAIL, MEETING, CONSULTATION, TEST_DRIVE -> true;
            default -> false;
        };
    }
}
