package com.mekong.identity.dto;

public enum PortalType {
    CUSTOMER("customer"),
    INTERNAL("internal");

    private final String pathSegment;

    PortalType(String pathSegment) {
        this.pathSegment = pathSegment;
    }

    public String pathSegment() {
        return pathSegment;
    }
}
