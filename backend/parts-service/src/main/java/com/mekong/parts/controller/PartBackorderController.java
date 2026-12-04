package com.mekong.parts.controller;

import com.mekong.parts.common.response.ApiResponse;
import com.mekong.parts.dto.PartPurchaseOrderStatus;
import com.mekong.parts.dto.backorder.PartBackorderCancelRequestDTO;
import com.mekong.parts.dto.backorder.PartBackorderCreateRequestDTO;
import com.mekong.parts.dto.backorder.PartBackorderReceiveRequestDTO;
import com.mekong.parts.dto.backorder.PartBackorderReceiveResponseDTO;
import com.mekong.parts.dto.backorder.PartBackorderResponseDTO;
import com.mekong.parts.service.PartBackorderService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

/**
 * REST Controller cho phân hệ Đặt hàng bù phụ tùng (Backorder).
 * Cung cấp API tạo đơn đặt bù theo Job Card và tra cứu cho Thủ kho / Cố vấn dịch vụ.
 */
@RestController
@RequestMapping("/api/v1/parts")
public class PartBackorderController {

    private final PartBackorderService backorderService;

    public PartBackorderController(PartBackorderService backorderService) {
        this.backorderService = backorderService;
    }

    /**
     * POST /api/v1/parts/job-cards/{jobCardId}/backorders
     * Tạo đơn đặt hàng bù (Backorder) cho một Job Card xưởng khi thiếu linh kiện.
     * Hỗ trợ Idempotency Retry qua requestId trong request body.
     */
    @PostMapping("/job-cards/{jobCardId}/backorders")
    public ResponseEntity<ApiResponse<PartBackorderResponseDTO>> createJobCardBackorder(
            @PathVariable("jobCardId") UUID jobCardId,
            @Valid @RequestBody PartBackorderCreateRequestDTO request) {
        PartBackorderResponseDTO backorder = backorderService.createJobCardBackorder(jobCardId, request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Tạo đơn đặt hàng bù (Backorder) thành công", backorder));
    }

    /**
     * GET /api/v1/parts/job-cards/{jobCardId}/backorders
     * Tra cứu danh sách các đơn đặt hàng bù (Backorder) gắn với một Lệnh sửa chữa cụ thể.
     */
    @GetMapping("/job-cards/{jobCardId}/backorders")
    public ResponseEntity<ApiResponse<List<PartBackorderResponseDTO>>> getJobCardBackorders(
            @PathVariable("jobCardId") UUID jobCardId) {
        List<PartBackorderResponseDTO> backorders = backorderService.getJobCardBackorders(jobCardId);
        String message = backorders.isEmpty()
                ? "Lệnh sửa chữa này hiện chưa có đơn đặt hàng bù (Backorder) nào"
                : "Tra cứu danh sách Backorder của Lệnh sửa chữa thành công";
        return ResponseEntity.ok(ApiResponse.ok(message, backorders));
    }

    /**
     * GET /api/v1/parts/backorders
     * Tra cứu toàn bộ danh sách đơn đặt hàng bù dành cho màn hình Quản lý Kho (hỗ trợ lọc theo orderStatus).
     */
    @GetMapping("/backorders")
    public ResponseEntity<ApiResponse<List<PartBackorderResponseDTO>>> getAllBackorders(
            @RequestParam(name = "status", required = false) PartPurchaseOrderStatus status) {
        List<PartBackorderResponseDTO> backorders = backorderService.getAllBackorders(status);
        return ResponseEntity.ok(ApiResponse.ok("Tra cứu danh sách đơn đặt hàng bù thành công", backorders));
    }

    /**
     * GET /api/v1/parts/backorders/{poId}
     * Tra cứu chi tiết một đơn đặt hàng bù theo mã PO ID.
     */
    @GetMapping("/backorders/{poId}")
    public ResponseEntity<ApiResponse<PartBackorderResponseDTO>> getBackorderById(
            @PathVariable("poId") UUID poId) {
        PartBackorderResponseDTO backorder = backorderService.getBackorderById(poId);
        return ResponseEntity.ok(ApiResponse.ok("Tra cứu chi tiết đơn đặt hàng bù thành công", backorder));
    }

    /**
     * POST /api/v1/parts/backorders/{poId}/receive
     * Nhận hàng từ đơn đặt hàng bù (Backorder) từ hãng về kho (hỗ trợ nhận từng phần hoặc toàn bộ).
     * Cập nhật số lượng tồn kho (quantity_on_hand), tính lại giá vốn bình quân gia quyền và ghi nhận stock transaction.
     */
    @PostMapping("/backorders/{poId}/receive")
    public ResponseEntity<ApiResponse<PartBackorderReceiveResponseDTO>> receiveBackorder(
            @PathVariable("poId") UUID poId,
            @Valid @RequestBody PartBackorderReceiveRequestDTO request) {
        PartBackorderReceiveResponseDTO response = backorderService.receiveBackorder(poId, request);
        return ResponseEntity.ok(ApiResponse.ok("Nhận hàng vào kho thành công", response));
    }

    /**
     * POST /api/v1/parts/backorders/{poId}/cancel
     * Hủy đơn đặt hàng bù (Backorder) trước khi hàng về kho (cho phép hủy ở trạng thái DRAFT hoặc ORDERED_FACTORY).
     * Idempotent nếu đơn đã ở trạng thái CANCELLED; từ chối (409) nếu đơn đang IN_TRANSIT hoặc đã RECEIVED.
     */
    @PostMapping("/backorders/{poId}/cancel")
    public ResponseEntity<ApiResponse<PartBackorderResponseDTO>> cancelBackorder(
            @PathVariable("poId") UUID poId,
            @Valid @RequestBody(required = false) PartBackorderCancelRequestDTO request) {
        PartBackorderResponseDTO response = backorderService.cancelBackorder(poId, request);
        return ResponseEntity.ok(ApiResponse.ok("Hủy đơn đặt hàng bù (Backorder) thành công", response));
    }
}
