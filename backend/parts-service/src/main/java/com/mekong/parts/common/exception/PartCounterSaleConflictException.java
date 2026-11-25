package com.mekong.parts.common.exception;

/**
 * Exception ném ra khi có xung đột trong quá trình tạo phiếu bán lẻ tại quầy (HTTP 409 CONFLICT),
 * chẳng hạn như thiếu tồn kho khả dụng, vi phạm quy tắc All-or-Nothing, hoặc xung đột Idempotency (cùng requestId nhưng payload khác).
 */
public class PartCounterSaleConflictException extends RuntimeException {

    private final Object conflictData;

    public PartCounterSaleConflictException(String message) {
        super(message);
        this.conflictData = null;
    }

    public PartCounterSaleConflictException(String message, Object conflictData) {
        super(message);
        this.conflictData = conflictData;
    }

    public Object getConflictData() {
        return conflictData;
    }
}
