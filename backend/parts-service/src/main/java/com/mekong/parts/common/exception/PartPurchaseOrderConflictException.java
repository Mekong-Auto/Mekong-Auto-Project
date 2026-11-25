package com.mekong.parts.common.exception;

/**
 * Ngoại lệ ném ra khi có xung đột dữ liệu trong nghiệp vụ Đơn mua hàng OEM (Purchase Order),
 * ví dụ: gửi lại cùng một requestId (Idempotency Key) nhưng khác danh sách phụ tùng hoặc số lượng (Payload Mismatch).
 * Sẽ được xử lý và trả về HTTP 409 CONFLICT.
 */
public class PartPurchaseOrderConflictException extends RuntimeException {

    public PartPurchaseOrderConflictException(String message) {
        super(message);
    }

    public PartPurchaseOrderConflictException(String message, Throwable cause) {
        super(message, cause);
    }
}
