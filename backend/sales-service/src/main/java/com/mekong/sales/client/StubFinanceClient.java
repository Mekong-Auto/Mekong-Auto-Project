package com.mekong.sales.client;

import java.math.BigDecimal;
import java.util.Optional;
import java.util.UUID;

public final class StubFinanceClient implements FinanceClient {
    @Override
    public Optional<BigDecimal> findConfirmedPaidAmount(UUID contractId) {
        return Optional.empty();
    }
}
