package com.mekong.parts.controller;

import com.mekong.parts.common.response.ApiResponse;
import com.mekong.parts.dto.po.PartPurchaseOrderCreateRequestDTO;
import com.mekong.parts.dto.po.PartPurchaseOrderResponseDTO;
import com.mekong.parts.service.PartPurchaseOrderService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * REST Controller cho phân hệ Đơn mua hàng phụ tùng từ nhà máy OEM (OEM Purchase Orders).
 * Cung cấp API tạo đơn mua hàng bổ sung kho đại lý (Stock Replenishment) cho Thủ kho và Quản lý Phụ tùng.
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
}
