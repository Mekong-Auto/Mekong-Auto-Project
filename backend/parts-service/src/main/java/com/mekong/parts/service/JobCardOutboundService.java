package com.mekong.parts.service;

import com.mekong.parts.dto.JobCardOutboundPreviewDTO;
import com.mekong.parts.dto.JobCardPartResponseDTO;

import java.util.List;
import java.util.UUID;

/**
 * Service nghiệp vụ quản lý xuất kho phụ tùng theo Lệnh sửa chữa (Workshop Stock Outbound).
 */
public interface JobCardOutboundService {

    /**
     * Tra cứu danh sách các dòng phụ tùng thuộc một Lệnh sửa chữa (Job Card).
     *
     * @param jobCardId Định danh UUID của Lệnh sửa chữa
     * @return Danh sách các dòng phụ tùng chi tiết (kèm thông tin SKU, tên, số lượng, trạng thái)
     */
    List<JobCardPartResponseDTO> getJobCardParts(UUID jobCardId);

    /**
     * Xem trước (Preview) khả năng cấp phát phụ tùng cho Lệnh sửa chữa dựa trên tồn kho thực tế.
     * Phương thức chỉ đọc (Read-only), tuyệt đối không thay đổi tồn kho hay dữ liệu database.
     *
     * @param jobCardId Định danh UUID của Lệnh sửa chữa
     * @return Kết quả xem trước phân tích từng dòng phụ tùng (đủ hàng, thiếu hàng, đã cấp phát đủ, chưa duyệt)
     */
    JobCardOutboundPreviewDTO previewOutbound(UUID jobCardId);
}
