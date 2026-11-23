package com.mekong.sales.exception;

import com.mekong.sales.entity.LeadStatus;

public class LeadAssignmentNotAllowedException extends RuntimeException {
    private final LeadStatus status;
    public LeadAssignmentNotAllowedException(LeadStatus status) {
        super("Lead assignment is not allowed");
        this.status = status;
    }
    public LeadStatus getStatus() { return status; }
}
