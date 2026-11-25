package com.mekong.parts.controller;

import com.mekong.parts.common.response.ApiResponse;
import com.mekong.parts.dto.PageResponse;
import com.mekong.parts.dto.countersale.CounterSalePreviewRequestDTO;
import com.mekong.parts.dto.countersale.CounterSalePreviewResponseDTO;
import com.mekong.parts.dto.countersale.CounterSaleResponseDTO;
import com.mekong.parts.dto.countersale.CounterSaleSummaryResponseDTO;
import com.mekong.parts.dto.countersale.CreateCounterSaleRequestDTO;
import com.mekong.parts.service.PartCounterSaleService;
import jakarta.validation.Valid;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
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

import java.time.LocalDateTime;
import java.util.UUID;

/**
 * Controller cung cấp REST APIs cho nghiệp vụ Bán phụ tùng tại quầy (POS Counter Sales).
 */
@RestController
@RequestMapping("/api/v1/parts/counter-sales")
public class PartCounterSaleController {

    private final PartCounterSaleService partCounterSaleService;

    public PartCounterSaleController(PartCounterSaleService partCounterSaleService) {
        this.partCounterSaleService = partCounterSaleService;
    }

    /**
     * Xem trước (Preview) giỏ hàng: kiểm tra tồn khả dụng, tính giá niêm yết và tổng tiền tạm tính.
     * Không thay đổi dữ liệu kho, không khóa tài nguyên.
     */
    @PostMapping("/preview")
    public ResponseEntity<ApiResponse<CounterSalePreviewResponseDTO>> previewSale(
            @Valid @RequestBody CounterSalePreviewRequestDTO request) {
        CounterSalePreviewResponseDTO preview = partCounterSaleService.previewSale(request);
        return ResponseEntity.ok(ApiResponse.ok("Xem trước giỏ hàng bán lẻ thành công", preview));
    }

    /**
     * Tạo mới và xác nhận xuất kho phiếu bán lẻ phụ tùng tại quầy.
     * Trừ tồn kho quantity_on_hand, ghi nhận stock transaction OUTBOUND_POS trong 1 transaction ACID.
     */
    @PostMapping
    public ResponseEntity<ApiResponse<CounterSaleResponseDTO>> createSale(
            @Valid @RequestBody CreateCounterSaleRequestDTO request) {
        CounterSaleResponseDTO response = partCounterSaleService.createSale(request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Tạo phiếu bán lẻ và xuất kho thành công", response));
    }

    /**
     * Tra cứu chi tiết phiếu bán lẻ theo saleId.
     */
    @GetMapping("/{saleId}")
    public ResponseEntity<ApiResponse<CounterSaleResponseDTO>> getSaleById(@PathVariable("saleId") UUID saleId) {
        CounterSaleResponseDTO response = partCounterSaleService.getSaleById(saleId);
        return ResponseEntity.ok(ApiResponse.ok("Lấy thông tin chi tiết phiếu bán lẻ thành công", response));
    }

    /**
     * Tra cứu và phân trang danh sách lịch sử bán lẻ phụ tùng.
     */
    @GetMapping
    public ResponseEntity<ApiResponse<PageResponse<CounterSaleSummaryResponseDTO>>> getSales(
            @RequestParam(value = "warehouseStaffId", required = false) UUID warehouseStaffId,
            @RequestParam(value = "customerId", required = false) UUID customerId,
            @RequestParam(value = "startDate", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime startDate,
            @RequestParam(value = "endDate", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime endDate,
            @RequestParam(value = "search", required = false) String search,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = "20") int size,
            @RequestParam(value = "sortBy", defaultValue = "createdAt") String sortBy,
            @RequestParam(value = "sortDirection", defaultValue = "DESC") String sortDirection) {

        Sort sort = Sort.by(Sort.Direction.fromString(sortDirection), sortBy);
        Pageable pageable = PageRequest.of(page, size, sort);

        PageResponse<CounterSaleSummaryResponseDTO> response = partCounterSaleService.getSales(
                warehouseStaffId, customerId, startDate, endDate, search, pageable);
        return ResponseEntity.ok(ApiResponse.ok("Lấy danh sách phiếu bán lẻ thành công", response));
    }
}
