package com.mekong.identity.dto;

public enum PortalType {
    CUSTOMER,
    INTERNAL;

    public boolean accepts(String userType) {
        return name().equalsIgnoreCase(userType);
    }

    public String pathSegment() {
        return name().toLowerCase();
    }
}
