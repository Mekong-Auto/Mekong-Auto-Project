package com.mekong.sales.exception;

import com.mekong.sales.entity.LeadStatus;

public class LeadStatusException extends RuntimeException {
    private final String code;
    private final LeadStatus from;
    private final LeadStatus to;
    public LeadStatusException(String code, LeadStatus from, LeadStatus to) {
        super("Lead status change is not allowed"); this.code = code; this.from = from; this.to = to;
    }
    public String getCode() { return code; }
    public LeadStatus getFrom() { return from; }
    public LeadStatus getTo() { return to; }
}
