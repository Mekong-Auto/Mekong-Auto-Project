package com.mekong.parts.controller;

import com.mekong.parts.common.response.ApiResponse;
import com.mekong.parts.dto.StockInboundRequestDTO;
import com.mekong.parts.dto.StockInboundResponseDTO;
import com.mekong.parts.service.StockInboundService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/**
 * REST Controller cho nghiệp vụ Nhập kho Phụ tùng (Stock Inbound).
 */
@RestController
@RequestMapping("/api/v1/parts")
public class StockInboundController {

    private final StockInboundService stockInboundService;

    public StockInboundController(StockInboundService stockInboundService) {
        this.stockInboundService = stockInboundService;
    }

    /**
     * POST /api/v1/parts/{id}/stock-in/preview
     * Xem trước kết quả tính toán nhập kho (mô phỏng an toàn, không ghi database).
     */
    @PostMapping("/{id}/stock-in/preview")
    public ResponseEntity<ApiResponse<StockInboundResponseDTO>> previewStockInbound(
            @PathVariable("id") UUID id,
            @Valid @RequestBody StockInboundRequestDTO request) {
        StockInboundResponseDTO response = stockInboundService.previewStockInbound(id, request);
        return ResponseEntity.ok(ApiResponse.ok("Xem trước kết quả nhập kho thành công", response));
    }

    /**
     * POST /api/v1/parts/{id}/stock-in
     * Thực hiện nhập kho phụ tùng với Pessimistic Locking và lưu vết giao dịch vào part_stock_transactions.
     */
    @PostMapping("/{id}/stock-in")
    public ResponseEntity<ApiResponse<StockInboundResponseDTO>> importStock(
            @PathVariable("id") UUID id,
            @Valid @RequestBody StockInboundRequestDTO request) {
        StockInboundResponseDTO response = stockInboundService.importStock(id, request);
        return ResponseEntity.ok(ApiResponse.ok("Nhập kho phụ tùng thành công", response));
    }
}
