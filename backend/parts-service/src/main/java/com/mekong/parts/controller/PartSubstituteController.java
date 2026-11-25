package com.mekong.parts.controller;

import com.mekong.parts.common.exception.PartSubstituteConflictException;
import com.mekong.parts.common.response.ApiResponse;
import com.mekong.parts.dto.substitute.PartSubstituteCreateRequestDTO;
import com.mekong.parts.dto.substitute.PartSubstituteItemResponseDTO;
import com.mekong.parts.dto.substitute.PartSubstituteResponseDTO;
import com.mekong.parts.dto.substitute.PartSubstituteUpdateRequestDTO;
import com.mekong.parts.service.PartSubstituteService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

/**
 * REST Controller cung cấp các API Quản lý mã phụ tùng thay thế tương đương (Part Substitutes).
 */
@RestController
@RequestMapping("/api/v1/parts")
public class PartSubstituteController {

    private final PartSubstituteService substituteService;

    public PartSubstituteController(PartSubstituteService substituteService) {
        this.substituteService = substituteService;
    }

    /**
     * POST /api/v1/parts/{partId}/substitutes
     * Thiết lập mã thay thế cho phụ tùng (hỗ trợ tùy chọn tạo 2 chiều).
     *
     * @param partId  UUID của phụ tùng gốc
     * @param request Dữ liệu yêu cầu thiết lập mã thay thế
     */
    @PostMapping("/{partId}/substitutes")
    public ResponseEntity<ApiResponse<PartSubstituteResponseDTO>> createSubstitute(
            @PathVariable("partId") UUID partId,
            @Valid @RequestBody PartSubstituteCreateRequestDTO request
    ) {
        PartSubstituteResponseDTO result = substituteService.createSubstitute(partId, request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Thiết lập mã phụ tùng thay thế thành công", result));
    }

    /**
     * GET /api/v1/parts/{partId}/substitutes
     * Lấy danh sách mã thay thế trực tiếp theo UUID phụ tùng (kèm thông tin tồn kho thực tế).
     *
     * @param partId      UUID của phụ tùng
     * @param inStockOnly Lọc chỉ lấy những mã còn hàng khả dụng (mặc định false)
     */
    @GetMapping("/{partId}/substitutes")
    public ResponseEntity<ApiResponse<List<PartSubstituteItemResponseDTO>>> getSubstitutesByPartId(
            @PathVariable("partId") UUID partId,
            @RequestParam(value = "inStockOnly", defaultValue = "false") boolean inStockOnly
    ) {
        List<PartSubstituteItemResponseDTO> list = substituteService.getSubstitutesByPartId(partId, inStockOnly);
        return ResponseEntity.ok(ApiResponse.ok("Lấy danh sách mã phụ tùng thay thế thành công", list));
    }

    /**
     * GET /api/v1/parts/code/{partNumber}/substitutes
     * Lấy danh sách mã thay thế theo mã phụ tùng (partNumber - ví dụ PT-000001).
     * Tuân thủ quy ước route '/code/{partNumber}' hiện hữu của PartCatalogController.
     *
     * @param partNumber  Mã chuỗi của phụ tùng
     * @param inStockOnly Lọc chỉ lấy những mã còn hàng khả dụng (mặc định false)
     */
    @GetMapping("/code/{partNumber}/substitutes")
    public ResponseEntity<ApiResponse<List<PartSubstituteItemResponseDTO>>> getSubstitutesByPartNumber(
            @PathVariable("partNumber") String partNumber,
            @RequestParam(value = "inStockOnly", defaultValue = "false") boolean inStockOnly
    ) {
        List<PartSubstituteItemResponseDTO> list = substituteService.getSubstitutesByPartNumber(partNumber, inStockOnly);
        return ResponseEntity.ok(ApiResponse.ok("Lấy danh sách mã phụ tùng thay thế thành công", list));
    }

    /**
     * PUT /api/v1/parts/{partId}/substitutes/{substitutePartId}
     * Cập nhật ghi chú (notes) của quan hệ thay thế.
     *
     * @param partId           UUID của phụ tùng gốc
     * @param substitutePartId UUID của phụ tùng thay thế
     * @param request          Dữ liệu cập nhật ghi chú
     */
    @PutMapping("/{partId}/substitutes/{substitutePartId}")
    public ResponseEntity<ApiResponse<PartSubstituteResponseDTO>> updateSubstituteNotes(
            @PathVariable("partId") UUID partId,
            @PathVariable("substitutePartId") UUID substitutePartId,
            @Valid @RequestBody PartSubstituteUpdateRequestDTO request
    ) {
        PartSubstituteResponseDTO result = substituteService.updateSubstituteNotes(partId, substitutePartId, request);
        return ResponseEntity.ok(ApiResponse.ok("Cập nhật ghi chú quan hệ thay thế thành công", result));
    }

    /**
     * DELETE /api/v1/parts/{partId}/substitutes/{substitutePartId}
     * Xóa quan hệ thay thế (không xóa phụ tùng gốc hay phụ tùng thay thế trong danh mục).
     *
     * @param partId           UUID của phụ tùng gốc
     * @param substitutePartId UUID của phụ tùng thay thế
     * @param bidirectional    Cờ tùy chọn xóa luôn chiều ngược lại nếu có (mặc định false)
     */
    @DeleteMapping("/{partId}/substitutes/{substitutePartId}")
    public ResponseEntity<ApiResponse<Void>> deleteSubstitute(
            @PathVariable("partId") UUID partId,
            @PathVariable("substitutePartId") UUID substitutePartId,
            @RequestParam(value = "bidirectional", defaultValue = "false") boolean bidirectional
    ) {
        substituteService.deleteSubstitute(partId, substitutePartId, bidirectional);
        return ResponseEntity.ok(ApiResponse.ok("Xóa quan hệ phụ tùng thay thế thành công", null));
    }

    /**
     * Xử lý ngoại lệ xung đột dữ liệu quan hệ thay thế cục bộ để tránh can thiệp GlobalExceptionHandler.
     */
    @ExceptionHandler(PartSubstituteConflictException.class)
    public ResponseEntity<ApiResponse<Void>> handlePartSubstituteConflict(PartSubstituteConflictException ex) {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(ApiResponse.error(ex.getMessage()));
    }
}
