package com.mekong.finance.tax;

import java.math.BigDecimal;

public record TemporaryTaxResponse(
        boolean temporary,
        String policyVersion,
        String sourceDocument,
        String currency,
        TemporaryTaxRequest.PaymentMethod paymentMethod,
        BigDecimal vatRate,
        BigDecimal priceBeforeVat,
        BigDecimal vatAmount,
        BigDecimal priceIncludingVat,
        BigDecimal loanInterestAmount,
        String loanInterestVatTreatment,
        BigDecimal secondRegistrationFee,
        BigDecimal notaryFee,
        BigDecimal plateFee,
        BigDecimal inspectionFee,
        BigDecimal roadMaintenanceFee,
        BigDecimal compulsoryInsurancePremium,
        BigDecimal totalReferenceFees,
        BigDecimal vehicleAndFeesTotal,
        String notice) {
}
