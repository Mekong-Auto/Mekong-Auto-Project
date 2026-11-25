package com.mekong.parts.common.exception;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.ResponseStatus;

/**
 * Ngoại lệ ném ra khi có xung đột dữ liệu quan hệ mã phụ tùng thay thế (HTTP 409 CONFLICT),
 * ví dụ: thiết lập quan hệ thay thế đã tồn tại hoặc quan hệ hai chiều đã có sẵn.
 */
@ResponseStatus(HttpStatus.CONFLICT)
public class PartSubstituteConflictException extends RuntimeException {

    private static final long serialVersionUID = 1L;

    public PartSubstituteConflictException(String message) {
        super(message);
    }

    public PartSubstituteConflictException(String message, Throwable cause) {
        super(message, cause);
    }
}
