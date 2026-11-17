package com.mekong.parts.dto;

/**
 * Trạng thái kinh doanh thương mại của phụ tùng trong danh mục.
 */
public enum PartCommercialStatus {
    /**
     * Đang kinh doanh bình thường, cho phép xuất kho, bán lẻ và đặt hàng.
     */
    ACTIVE,

    /**
     * Đã ngừng kinh doanh (Soft Delete), dữ liệu tồn và lịch sử vẫn được bảo lưu.
     */
    DISCONTINUED
}
