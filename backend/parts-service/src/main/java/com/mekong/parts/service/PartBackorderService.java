package com.mekong.parts.service;

import com.mekong.parts.dto.PartPurchaseOrderStatus;
import com.mekong.parts.dto.backorder.PartBackorderCancelRequestDTO;
import com.mekong.parts.dto.backorder.PartBackorderCreateRequestDTO;
import com.mekong.parts.dto.backorder.PartBackorderReceiveRequestDTO;
import com.mekong.parts.dto.backorder.PartBackorderReceiveResponseDTO;
import com.mekong.parts.dto.backorder.PartBackorderResponseDTO;

import java.util.List;
import java.util.UUID;

/**
 * Service xử lý nghiệp vụ đặt hàng bù (Backorder) cho Lệnh sửa chữa xưởng.
 */
public interface PartBackorderService {

    /**
     * Tạo đơn đặt hàng bù (Backorder) cho Job Card khi thiếu hàng.
     * Hỗ trợ Idempotency Retry qua requestId chống tạo đơn trùng lặp.
     */
    PartBackorderResponseDTO createJobCardBackorder(UUID jobCardId, PartBackorderCreateRequestDTO request);

    /**
     * Tra cứu danh sách các đơn Backorder thuộc về một Job Card cụ thể.
     */
    List<PartBackorderResponseDTO> getJobCardBackorders(UUID jobCardId);

    /**
     * Tra cứu toàn bộ danh sách đơn Backorder (hỗ trợ lọc theo trạng thái).
     */
    List<PartBackorderResponseDTO> getAllBackorders(PartPurchaseOrderStatus status);

    /**
     * Tra cứu chi tiết một đơn Backorder theo PO ID.
     */
    PartBackorderResponseDTO getBackorderById(UUID poId);

    /**
     * Nhận hàng phụ tùng từ đơn đặt hàng bù (Backorder) về kho.
     * Hỗ trợ nhận một phần (Partial Receive) hoặc toàn bộ (Full Receive).
     * Cập nhật số lượng tồn kho (quantity_on_hand), tính lại giá vốn bình quân gia quyền và ghi nhận stock transaction.
     */
    PartBackorderReceiveResponseDTO receiveBackorder(UUID poId, PartBackorderReceiveRequestDTO request);

    /**
     * Hủy đơn đặt hàng bù (Backorder) khi phụ tùng chưa được giao về kho (trạng thái DRAFT hoặc ORDERED_FACTORY).
     * Hỗ trợ Idempotent khi đơn đã ở trạng thái CANCELLED. Từ chối nếu đơn đã IN_TRANSIT hoặc RECEIVED.
     */
    PartBackorderResponseDTO cancelBackorder(UUID poId, PartBackorderCancelRequestDTO request);
}
