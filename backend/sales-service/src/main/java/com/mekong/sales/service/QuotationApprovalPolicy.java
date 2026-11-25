package com.mekong.sales.service;

import com.mekong.sales.entity.QuotationApprovalStatus;
import com.mekong.sales.exception.QuotationException;
import com.mekong.sales.exception.QuotationTransitionException;
import java.util.UUID;

public final class QuotationApprovalPolicy {
    private QuotationApprovalPolicy() { }

    public static QuotationApprovalStatus submit(QuotationApprovalStatus from, boolean requiresApproval) {
        QuotationApprovalStatus to = requiresApproval ? QuotationApprovalStatus.PENDING : QuotationApprovalStatus.APPROVED;
        if (from != QuotationApprovalStatus.DRAFT) throw new QuotationTransitionException(from, to);
        return to;
    }

    public static void decide(QuotationApprovalStatus from, QuotationApprovalStatus to, UUID owner, UUID actor) {
        requirePending(from, to);
        requireDifferentActor(owner, actor);
    }

    static void requirePending(QuotationApprovalStatus from, QuotationApprovalStatus to) {
        if (from != QuotationApprovalStatus.PENDING) throw new QuotationTransitionException(from, to);
    }

    static void requireDifferentActor(UUID owner, UUID actor) {
        if (owner.equals(actor)) throw new QuotationException(422, "QUOTATION_SELF_APPROVAL_NOT_ALLOWED");
    }
}
