package com.mekong.parts.dto;

/**
 * Trạng thái của phiếu giữ hàng Backorder độc lập cho Lệnh sửa chữa (Part Backorder Hold).
 * Khớp với CHECK constraint của bảng public.part_backorder_holds:
 * CHECK (status IN ('HELD', 'ADOPTED', 'RELEASED'))
 */
public enum PartBackorderHoldStatus {
    /** Hàng đang được giữ kho vật lý bảo vệ cho Job Card (quantity_reserved đã tăng) */
    HELD,

    /** Đã chuyển giao toàn bộ sang Quotation Reservation chính thức khi khách duyệt báo giá */
    ADOPTED,

    /** Đã giải phóng hoàn toàn về tồn kho khả dụng chung (khi Job Card hủy hoặc giảm nhu cầu) */
    RELEASED,

    /** Đã đóng (kết hợp cả chuyển giao một phần và giải phóng phần còn lại, số lượng giữ còn lại = 0) */
    CLOSED
}
