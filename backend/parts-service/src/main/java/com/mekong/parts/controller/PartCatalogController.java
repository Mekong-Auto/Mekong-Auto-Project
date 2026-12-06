package com.mekong.parts.controller;

import com.mekong.parts.common.response.ApiResponse;
import com.mekong.parts.dto.CreatePartRequestDTO;
import com.mekong.parts.dto.PageResponse;
import com.mekong.parts.dto.PartCommercialStatus;
import com.mekong.parts.dto.PartDetailDTO;
import com.mekong.parts.dto.PartSummaryDTO;
import com.mekong.parts.dto.UpdatePartRequestDTO;
import com.mekong.parts.service.PartCatalogService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * REST Controller cung cấp API CRUD danh mục và tra cứu phụ tùng xe (T01–T05).
 */
@RestController
@RequestMapping("/api/v1/parts")
public class PartCatalogController {

    public static final Set<String> ALLOWED_SORT_PROPERTIES = Set.of(
            "partNumber", "partName", "retailPrice", "unitCost",
            "warrantyMonths", "minSafetyStock", "unit", "partId"
    );

    private final PartCatalogService partCatalogService;

    public PartCatalogController(PartCatalogService partCatalogService) {
        this.partCatalogService = partCatalogService;
    }

    /**
     * GET /api/v1/parts
     * Lấy danh sách phụ tùng có phân trang, tìm kiếm theo từ khóa và lọc theo trạng thái.
     *
     * @param keyword Từ khóa tìm kiếm theo mã hoặc tên (tùy chọn)
     * @param status  Trạng thái kinh doanh (ACTIVE hoặc DISCONTINUED)
     * @param page    Số trang (bắt đầu từ 0, mặc định 0)
     * @param size    Số phần tử mỗi trang (mặc định 20, tối đa 100)
     * @param sort    Tiêu chí sắp xếp (mặc định partNumber,asc)
     */
    @GetMapping
    public ResponseEntity<ApiResponse<PageResponse<PartSummaryDTO>>> getParts(
            @RequestParam(value = "keyword", required = false) String keyword,
            @RequestParam(value = "status", required = false) PartCommercialStatus status,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = "20") int size,
            @RequestParam(value = "sort", defaultValue = "partNumber,asc") String[] sort
    ) {
        Sort validatedSort = parseAndValidateSort(sort);
        Pageable pageable = PageRequest.of(page, size, validatedSort);

        Page<PartSummaryDTO> pageResult = partCatalogService.getPartsCatalog(keyword, status, pageable);
        PageResponse<PartSummaryDTO> response = PageResponse.from(pageResult);

        return ResponseEntity.ok(ApiResponse.ok("Lấy danh mục phụ tùng thành công", response));
    }

    /**
     * GET /api/v1/parts/{id}
     * Lấy thông tin chi tiết phụ tùng theo UUID.
     *
     * @param id UUID định danh của phụ tùng
     */
    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<PartDetailDTO>> getPartById(@PathVariable("id") UUID id) {
        PartDetailDTO detail = partCatalogService.getPartDetailById(id);
        return ResponseEntity.ok(ApiResponse.ok("Lấy chi tiết phụ tùng thành công", detail));
    }

    /**
     * GET /api/v1/parts/code/{partNumber}
     * Tra cứu nhanh chi tiết phụ tùng theo mã phụ tùng (partNumber).
     *
     * @param partNumber Mã định danh phụ tùng (ví dụ: PT-000001)
     */
    @GetMapping("/code/{partNumber}")
    public ResponseEntity<ApiResponse<PartDetailDTO>> getPartByPartNumber(@PathVariable("partNumber") String partNumber) {
        PartDetailDTO detail = partCatalogService.getPartDetailByPartNumber(partNumber);
        return ResponseEntity.ok(ApiResponse.ok("Tra cứu phụ tùng thành công", detail));
    }

    /**
     * POST /api/v1/parts
     * Thêm mới phụ tùng vào danh mục (T01).
     *
     * @param request Dữ liệu tạo mới phụ tùng
     */
    @PostMapping
    public ResponseEntity<ApiResponse<PartDetailDTO>> createPart(
            @Valid @RequestBody CreatePartRequestDTO request
    ) {
        PartDetailDTO created = partCatalogService.createPart(request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Thêm mới phụ tùng vào danh mục thành công", created));
    }

    /**
     * PUT /api/v1/parts/{id}
     * Cập nhật thông tin phụ tùng trong danh mục (T03).
     *
     * @param id      UUID của phụ tùng cần sửa
     * @param request Dữ liệu cập nhật
     */
    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<PartDetailDTO>> updatePart(
            @PathVariable("id") UUID id,
            @Valid @RequestBody UpdatePartRequestDTO request
    ) {
        PartDetailDTO updated = partCatalogService.updatePart(id, request);
        return ResponseEntity.ok(ApiResponse.ok("Cập nhật thông tin phụ tùng thành công", updated));
    }

    /**
     * DELETE /api/v1/parts/{id}
     * Ngừng kinh doanh phụ tùng (Soft Delete) (T04).
     *
     * @param id UUID của phụ tùng cần ngừng kinh doanh
     */
    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<PartDetailDTO>> discontinuePart(
            @PathVariable("id") UUID id
    ) {
        PartDetailDTO discontinued = partCatalogService.discontinuePart(id);
        return ResponseEntity.ok(ApiResponse.ok("Ngừng kinh doanh phụ tùng thành công", discontinued));
    }

    /**
     * PATCH /api/v1/parts/{id}/status
     * Cập nhật trạng thái kinh doanh / Kích hoạt lại (T05).
     * Hỗ trợ linh hoạt cả JSON Body {"status": "ACTIVE"} (chuẩn Frontend Staff Portal)
     * lẫn Query Parameter ?status=ACTIVE (chuẩn RESTful linh hoạt).
     *
     * @param id          UUID của phụ tùng
     * @param body        Payload tùy chọn chứa status ("ACTIVE" hoặc "DISCONTINUED")
     * @param statusParam Query param tùy chọn chứa status
     */
    @PatchMapping("/{id}/status")
    public ResponseEntity<ApiResponse<PartDetailDTO>> updatePartStatus(
            @PathVariable("id") UUID id,
            @RequestBody(required = false) Map<String, String> body,
            @RequestParam(value = "status", required = false) String statusParam
    ) {
        String statusStr = (body != null && body.containsKey("status")) ? body.get("status") : statusParam;
        PartCommercialStatus status = PartCommercialStatus.ACTIVE;
        if (statusStr != null && statusStr.equalsIgnoreCase("DISCONTINUED")) {
            status = PartCommercialStatus.DISCONTINUED;
        }
        PartDetailDTO updated = partCatalogService.updatePartStatus(id, status);
        return ResponseEntity.ok(ApiResponse.ok("Cập nhật trạng thái kinh doanh thành công", updated));
    }

    private Sort parseAndValidateSort(String[] sortParams) {
        if (sortParams == null || sortParams.length == 0) {
            return Sort.by(Sort.Direction.ASC, "partNumber");
        }

        // Trường hợp Spring MVC tách chuỗi "prop,dir" thành 2 phần tử ["partNumber", "asc"]
        if (sortParams.length == 2 && !sortParams[0].contains(",") && !sortParams[1].contains(",")) {
            String prop = sortParams[0].trim();
            String dirStr = sortParams[1].trim();
            validateSortProperty(prop);
            if (dirStr.equalsIgnoreCase("asc") || dirStr.equalsIgnoreCase("desc")) {
                Sort.Direction dir = dirStr.equalsIgnoreCase("desc") ? Sort.Direction.DESC : Sort.Direction.ASC;
                return Sort.by(new Sort.Order(dir, prop));
            } else {
                throw new IllegalArgumentException("Chiều sắp xếp không hợp lệ: '" + dirStr + "'. Hỗ trợ: asc, desc");
            }
        }

        List<Sort.Order> orders = new ArrayList<>();
        for (String param : sortParams) {
            if (param == null || param.trim().isEmpty()) {
                continue;
            }
            String[] parts = param.split(",");
            String property = parts[0].trim();
            validateSortProperty(property);

            Sort.Direction direction = Sort.Direction.ASC;
            if (parts.length > 1) {
                String dirStr = parts[1].trim();
                if (dirStr.equalsIgnoreCase("desc")) {
                    direction = Sort.Direction.DESC;
                } else if (dirStr.equalsIgnoreCase("asc")) {
                    direction = Sort.Direction.ASC;
                } else {
                    throw new IllegalArgumentException("Chiều sắp xếp không hợp lệ: '" + dirStr + "'. Hỗ trợ: asc, desc");
                }
            }
            orders.add(new Sort.Order(direction, property));
        }

        return orders.isEmpty() ? Sort.by(Sort.Direction.ASC, "partNumber") : Sort.by(orders);
    }

    private void validateSortProperty(String property) {
        if (!ALLOWED_SORT_PROPERTIES.contains(property)) {
            throw new IllegalArgumentException(String.format(
                    "Trường sắp xếp không hợp lệ: '%s'. Các trường được hỗ trợ: %s",
                    property, ALLOWED_SORT_PROPERTIES));
        }
    }
}
