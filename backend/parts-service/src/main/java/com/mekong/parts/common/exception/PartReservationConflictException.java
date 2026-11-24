package com.mekong.parts.common.exception;

import com.mekong.parts.dto.PartReservationConflictResponseDTO;

/**
 * Exception ném ra khi có xung đột trong quá trình giữ chỗ phụ tùng (HTTP 409 CONFLICT),
 * chẳng hạn như thiếu tồn kho theo quy tắc All-or-Nothing, hoặc đã có reservation phiên bản khác đang ACTIVE.
 */
public class PartReservationConflictException extends RuntimeException {

    private final PartReservationConflictResponseDTO conflictData;

    public PartReservationConflictException(String message) {
        super(message);
        this.conflictData = null;
    }

    public PartReservationConflictException(String message, PartReservationConflictResponseDTO conflictData) {
        super(message);
        this.conflictData = conflictData;
    }

    public PartReservationConflictResponseDTO getConflictData() {
        return conflictData;
    }
}
