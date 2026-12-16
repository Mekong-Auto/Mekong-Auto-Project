package com.mekong.finance.sales;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;

public interface SalesGateway {
    Reservation reservation(UUID id);
    Contract contract(UUID id);
    void confirmDeposit(UUID reservationId, UUID transactionId);
    void confirmPayment(UUID contractId, BigDecimal absolutePaidAmount);

    @JsonIgnoreProperties(ignoreUnknown = true)
    record Reservation(UUID id, String vin, UUID leadId, UUID depositId, String status, OffsetDateTime expiresAt) { }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record Contract(UUID id, UUID reservationId, UUID leadId, String vin, BigDecimal totalPrice,
                    BigDecimal paidAmount, String contractStatus) { }
}
