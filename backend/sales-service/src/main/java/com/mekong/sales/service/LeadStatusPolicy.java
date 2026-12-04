package com.mekong.sales.service;

import com.mekong.sales.entity.LeadStatus;
import com.mekong.sales.exception.LeadStatusException;
import java.util.List;

public final class LeadStatusPolicy {
    private static final List<LeadStatus> PROGRESS = List.of(LeadStatus.NEW, LeadStatus.CONTACTED,
            LeadStatus.TEST_DRIVEN, LeadStatus.NEGOTIATING);
    private LeadStatusPolicy() { }
    public static void check(LeadStatus from, LeadStatus to) {
        if (to == LeadStatus.WON) {
            if (from == LeadStatus.NEGOTIATING) return;
            throw new LeadStatusException("LEAD_STATUS_NOT_ALLOWED", from, to);
        }
        if (PROGRESS.contains(from) && (to == LeadStatus.LOST || PROGRESS.indexOf(to) > PROGRESS.indexOf(from))) return;
        throw new LeadStatusException("LEAD_STATUS_TRANSITION_INVALID", from, to);
    }
}
