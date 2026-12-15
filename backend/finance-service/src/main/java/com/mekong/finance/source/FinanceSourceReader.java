package com.mekong.finance.source;

import com.mekong.finance.domain.InvoiceSourceType;

import java.util.UUID;

/**
 * Contract để Agent 2 triển khai adapter đọc dữ liệu nguồn (Workshop/Parts) trong package client.
 * Không được gọi trong khi đang giữ database transaction hoặc row lock của Finance.
 */
public interface FinanceSourceReader {

    boolean supports(InvoiceSourceType sourceType);

    /**
     * Đọc snapshot bất biến từ service nguồn theo sourceType và sourceId.
     *
     * @param sourceType Loại nguồn hóa đơn (SERVICE_REPAIR hoặc PARTS_RETAIL).
     * @param sourceId ID nguồn (jobCardId cho SERVICE_REPAIR; saleId cho PARTS_RETAIL).
     * @param requestedRevisionId Revision nguồn nếu client gửi kèm (ví dụ quotationId); có thể null.
     * @return Snapshot bất biến chứa tiền, thuế, items và fingerprint nguồn.
     */
    FinanceSourceSnapshot readSnapshot(InvoiceSourceType sourceType, UUID sourceId, UUID requestedRevisionId);
}
