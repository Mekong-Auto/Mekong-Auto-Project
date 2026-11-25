package com.mekong.sales.dto.request;

import com.mekong.sales.security.CurrentActor;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.util.UUID;

public class CreateQuotationRequest extends QuotationFields {
    private UUID leadId;
    @NotNull public UUID getLeadId() { return leadId; }
    public void setLeadId(String value) { leadId = value == null ? null : CurrentActor.parseUserId(value); }
    @Override @NotNull public Integer getVariantId() { return super.getVariantId(); }
    @Override @NotNull public BigDecimal getBasePrice() { return super.getBasePrice(); }
    @Override public BigDecimal getAccessoriesAmount() {
        return hasField("accessoriesAmount") ? super.getAccessoriesAmount() : BigDecimal.ZERO;
    }
    @Override public BigDecimal getDiscountAmount() { return hasField("discountAmount") ? super.getDiscountAmount() : BigDecimal.ZERO; }
    @Override public BigDecimal getRegistrationFeeEstimated() { return hasField("registrationFeeEstimated") ? super.getRegistrationFeeEstimated() : BigDecimal.ZERO; }
    @Override public BigDecimal getInsuranceEstimated() { return hasField("insuranceEstimated") ? super.getInsuranceEstimated() : BigDecimal.ZERO; }
}
