package com.mekong.parts.dto;

/**
 * Trạng thái phụ tùng trong Lệnh sửa chữa (Job Card).
 * Khớp hoàn toàn với CHECK constraint của bảng public.job_card_parts:
 * CHECK (status IN ('DRAFT','WAITING_APPROVAL','APPROVED','RESERVED','OUT_OF_STOCK','ISSUED','RETURNED'))
 */
public enum JobCardPartStatus {
    /** Bản nháp, kỹ thuật viên hoặc cố vấn vừa thêm vào lệnh */
    DRAFT,

    /** Chờ khách hàng hoặc quản đốc phê duyệt */
    WAITING_APPROVAL,

    /** Đã được duyệt, sẵn sàng để giữ kho hoặc xuất kho */
    APPROVED,

    /** Đã giữ chỗ trong kho (tăng quantity_reserved, giảm quantity_available) */
    RESERVED,

    /** Kho hết hàng, cần đặt hàng OEM (Backorder) */
    OUT_OF_STOCK,

    /** Đã xuất kho vật lý cho xưởng dịch vụ (tăng quantity_issued, giảm quantity_on_hand) */
    ISSUED,

    /** Phụ tùng không dùng hết hoặc sai quy cách hoàn trả lại kho */
    RETURNED
}
