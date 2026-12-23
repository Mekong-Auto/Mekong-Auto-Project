package com.mekong.sales.dto.response;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

public record ContractRevenueReportResponse(
        OffsetDateTime from,
        OffsetDateTime to,
        String currency,
        long signedContractCount,
        BigDecimal signedContractValue) {
}
