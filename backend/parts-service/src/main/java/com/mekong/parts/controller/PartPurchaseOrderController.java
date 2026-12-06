package com.mekong.parts.controller;

import com.mekong.parts.common.response.ApiResponse;
import com.mekong.parts.dto.PartPurchaseOrderStatus;
import com.mekong.parts.dto.po.PartPurchaseOrderCreateRequestDTO;
import com.mekong.parts.dto.po.PartPurchaseOrderReceiveRequestDTO;
import com.mekong.parts.dto.po.PartPurchaseOrderReceiveResponseDTO;
import com.mekong.parts.dto.po.PartPurchaseOrderResponseDTO;
import com.mekong.parts.service.PartPurchaseOrderService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.UUID;

/**
 * REST Controller cho phân hệ Đơn mua hàng phụ tùng từ nhà máy OEM (OEM Purchase Orders).
 * Cung cấp API tạo đơn mua hàng bổ sung kho đại lý (Stock Replenishment) và tra cứu cho Quản lý Phụ tùng / Thủ kho.
 */
@RestController
@RequestMapping("/api/v1/parts/purchase-orders")
public class PartPurchaseOrderController {

    private final PartPurchaseOrderService purchaseOrderService;

    public PartPurchaseOrderController(PartPurchaseOrderService purchaseOrderService) {
        this.purchaseOrderService = purchaseOrderService;
    }

    /**
     * POST /api/v1/parts/purchase-orders
     * Tạo đơn mua hàng phụ tùng chính hãng từ nhà máy OEM để bổ sung tồn kho đại lý 3S (Giai đoạn 1).
     * Hỗ trợ Idempotency Retry qua requestId trong request body.
     */
    @PostMapping
    public ResponseEntity<ApiResponse<PartPurchaseOrderResponseDTO>> createPurchaseOrder(
            @Valid @RequestBody PartPurchaseOrderCreateRequestDTO request) {
        PartPurchaseOrderResponseDTO response = purchaseOrderService.createPurchaseOrder(request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Tạo đơn mua hàng OEM bổ sung kho thành công", response));
    }

    /**
     * GET /api/v1/parts/purchase-orders
     * Tra cứu danh sách đơn mua hàng OEM bổ sung kho đại lý (Giai đoạn 2).
     * Hỗ trợ phân trang, lọc theo trạng thái và khoảng ngày tạo.
     * Tách biệt cấp đơn, hoàn toàn không trả nhầm đơn Backorder gắn Job Card.
     */
    @GetMapping
    public ResponseEntity<ApiResponse<Page<PartPurchaseOrderResponseDTO>>> getPurchaseOrders(
            @RequestParam(value = "status", required = false) PartPurchaseOrderStatus status,
            @RequestParam(value = "fromDate", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(value = "toDate", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            Pageable pageable) {
        Page<PartPurchaseOrderResponseDTO> response = purchaseOrderService.getPurchaseOrders(status, fromDate, toDate, pageable);
        return ResponseEntity.ok(ApiResponse.ok("Tra cứu danh sách đơn mua hàng OEM thành công", response));
    }

    /**
     * GET /api/v1/parts/purchase-orders/{poId}
     * Tra cứu chi tiết một đơn mua hàng OEM bổ sung kho theo mã poId (Giai đoạn 2).
     * Trả về thông tin đơn và tiến độ nhận từng dòng phụ tùng (quantityOrdered, quantityReceived, quantityPending).
     * Trả về HTTP 404 nếu không tìm thấy hoặc nếu poId thuộc đơn Backorder gắn Job Card.
     */
    @GetMapping("/{poId}")
    public ResponseEntity<ApiResponse<PartPurchaseOrderResponseDTO>> getPurchaseOrderById(
            @PathVariable("poId") UUID poId) {
        PartPurchaseOrderResponseDTO response = purchaseOrderService.getPurchaseOrderById(poId);
        return ResponseEntity.ok(ApiResponse.ok("Tra cứu chi tiết đơn mua hàng OEM thành công", response));
    }

    /**
     * POST /api/v1/parts/purchase-orders/{poId}/receive
     * Nhận hàng từ nhà máy OEM về kho đại lý 3S (Stock Replenishment Goods Receipt).
     * Hỗ trợ nhận từng phần (Partial Receive) hoặc toàn phần, cập nhật tồn kho vật lý quantity_on_hand,
     * tính toán giá vốn bình quân gia quyền theo StockCostCalculator, ghi nhật ký part_stock_transactions,
     * bảo đảm an toàn Concurrency, Idempotency Retry và Deadlock Prevention.
     */
    @PostMapping("/{poId}/receive")
    public ResponseEntity<ApiResponse<PartPurchaseOrderReceiveResponseDTO>> receivePurchaseOrder(
            @PathVariable("poId") UUID poId,
            @Valid @RequestBody PartPurchaseOrderReceiveRequestDTO request) {
        PartPurchaseOrderReceiveResponseDTO response = purchaseOrderService.receivePurchaseOrder(poId, request);
        return ResponseEntity.ok(ApiResponse.ok("Nhận hàng đơn mua hàng OEM bổ sung kho thành công", response));
    }
}

