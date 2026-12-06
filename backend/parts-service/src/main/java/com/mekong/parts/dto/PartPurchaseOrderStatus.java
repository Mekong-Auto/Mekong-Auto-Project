package com.mekong.parts.dto;

/**
 * Trạng thái của Đơn đặt hàng phụ tùng (khớp với CHECK constraint bảng parts_purchase_orders).
 */
public enum PartPurchaseOrderStatus {
    DRAFT,
    ORDERED_FACTORY,
    IN_TRANSIT,
    RECEIVED,
    CANCELLED
}
