package com.mekong.sales.exception;

import com.mekong.sales.entity.QuotationApprovalStatus;
import java.util.Map;

public class QuotationTransitionException extends QuotationException {
    public QuotationTransitionException(QuotationApprovalStatus from, QuotationApprovalStatus to) {
        super(422, "QUOTATION_STATUS_TRANSITION_INVALID", Map.of("from", from.name(), "to", to.name()));
    }
}
