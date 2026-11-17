package com.mekong.parts.dto;

/**
 * Trạng thái vòng đời của một phiếu giữ chỗ phụ tùng (Part Reservation).
 */
public enum PartReservationStatus {
    /**
     * Đang có hiệu lực giữ tồn kho (quantity_reserved đang tăng).
     */
    ACTIVE,

    /**
     * Đã giải phóng giữ chỗ khi khách hàng từ chối hoặc hủy báo giá.
     */
    RELEASED,

    /**
     * Bị hủy do lệnh sửa chữa bị hủy hoặc thay thế bởi phiên bản mới.
     */
    CANCELLED,

    /**
     * Đã hoàn tất xuất kho thực tế cho thợ sửa chữa (Outbound Fulfilled).
     */
    FULFILLED
}
