package com.mekong.sales.client;

import java.math.BigDecimal;
import java.util.Optional;
import java.util.UUID;

public interface FinanceClient {
    Optional<BigDecimal> findConfirmedPaidAmount(UUID contractId);
}
