package com.mekong.workshop.util;

import java.util.Locale;

/**
 * Chuẩn hóa mã 5 loại dịch vụ xưởng (và các alias tương thích) về đúng bộ mã canonical
 * khớp với CHECK constraint trong migration 041_workshop_normalize_type_constraints.sql.
 */
public final class WorkshopServiceTypes {
    private WorkshopServiceTypes() {
    }

    /**
     * Chuẩn hóa loại dịch vụ cho bảng {@code service_appointments.appointment_type}.
     * Giữ nguyên {@code RECALL} và {@code RECALL_SERVICE} theo constraint 041.
     * Trả về {@code null} nếu không hợp lệ.
     */
    public static String normalizeAppointmentType(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        return switch (raw.trim().toUpperCase(Locale.ROOT)) {
            case "PERIODIC_MAINTENANCE", "MAINTENANCE" -> "PERIODIC_MAINTENANCE";
            case "GENERAL_REPAIR", "REPAIR" -> "GENERAL_REPAIR";
            case "INSPECTION_PACKAGE", "INSPECTION", "PACKAGE_INSPECTION" -> "INSPECTION_PACKAGE";
            case "WARRANTY_CLAIM", "WARRANTY" -> "WARRANTY_CLAIM";
            case "RECALL" -> "RECALL";
            case "RECALL_SERVICE" -> "RECALL_SERVICE";
            default -> null;
        };
    }

    /**
     * Chuẩn hóa loại dịch vụ cho bảng {@code job_cards.service_type}.
     * Khớp đúng 6 mã trong {@code ck_job_cards_service_type}:
     * PERIODIC_MAINTENANCE, GENERAL_REPAIR, BODY_PAINT, RECALL_SERVICE, WARRANTY_CLAIM, INSPECTION_PACKAGE.
     * Trả về {@code null} nếu không hợp lệ.
     */
    public static String normalizeJobCardServiceType(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        return switch (raw.trim().toUpperCase(Locale.ROOT)) {
            case "PERIODIC_MAINTENANCE", "MAINTENANCE" -> "PERIODIC_MAINTENANCE";
            case "GENERAL_REPAIR", "REPAIR" -> "GENERAL_REPAIR";
            case "INSPECTION_PACKAGE", "INSPECTION", "PACKAGE_INSPECTION" -> "INSPECTION_PACKAGE";
            case "WARRANTY_CLAIM", "WARRANTY" -> "WARRANTY_CLAIM";
            case "RECALL_SERVICE", "RECALL" -> "RECALL_SERVICE";
            case "BODY_PAINT" -> "BODY_PAINT";
            default -> null;
        };
    }
}
