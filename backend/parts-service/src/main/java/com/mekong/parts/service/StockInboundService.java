package com.mekong.parts.service;

import com.mekong.parts.dto.StockInboundRequestDTO;
import com.mekong.parts.dto.StockInboundResponseDTO;

import java.util.UUID;

/**
 * Interface nghiệp vụ Nhập kho Phụ tùng (Stock Inbound).
 */
public interface StockInboundService {

    /**
     * Xem trước kết quả tính toán nhập kho (tồn kho mới, giá vốn bình quân mới)
     * mà không thực hiện khóa ghi hoặc thay đổi cơ sở dữ liệu.
     *
     * @param partId  UUID phụ tùng
     * @param request Dữ liệu nhập kho
     * @return DTO kết quả mô phỏng
     */
    StockInboundResponseDTO previewStockInbound(UUID partId, StockInboundRequestDTO request);

    /**
     * Thực hiện nhập kho phụ tùng với cơ chế khóa bi quan (Pessimistic Locking).
     * <p>
     * LƯU Ý KIẾN TRÚC: Phương thức này hiện tại CHƯA ĐƯỢC PHÉP ghi cơ sở dữ liệu thật,
     * để chờ quyết định chính thức từ nhóm về cơ chế lưu vết lịch sử nhập kho (audit log).
     *
     * @param partId  UUID phụ tùng
     * @param request Dữ liệu nhập kho
     * @return DTO kết quả sau khi nhập kho
     */
    StockInboundResponseDTO importStock(UUID partId, StockInboundRequestDTO request);
}
