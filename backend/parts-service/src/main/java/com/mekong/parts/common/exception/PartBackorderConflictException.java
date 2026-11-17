package com.mekong.parts.common.exception;

/**
 * Ngoại lệ ném ra khi có xung đột dữ liệu trong nghiệp vụ Đặt hàng bù (Backorder),
 * ví dụ: gửi lại cùng một requestId (Idempotency Key) nhưng khác Job Card hoặc danh sách phụ tùng (Payload Mismatch).
 * Sẽ được xử lý và trả về HTTP 409 CONFLICT.
 */
public class PartBackorderConflictException extends RuntimeException {

    public PartBackorderConflictException(String message) {
        super(message);
    }

    public PartBackorderConflictException(String message, Throwable cause) {
        super(message, cause);
    }
}
