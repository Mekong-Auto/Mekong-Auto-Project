package com.mekong.sales.exception;

public class FeatureRealigningException extends RuntimeException {
    private final String reenablePhase;

    public FeatureRealigningException(String reenablePhase) {
        super("This feature is being aligned with the Sales v2 schema");
        this.reenablePhase = reenablePhase;
    }

    public String getReenablePhase() { return reenablePhase; }
}
