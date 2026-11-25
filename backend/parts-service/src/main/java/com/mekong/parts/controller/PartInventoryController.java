package com.mekong.parts.controller;

import com.mekong.parts.common.response.ApiResponse;
import com.mekong.parts.dto.PageResponse;
import com.mekong.parts.dto.PartInventoryDTO;
import com.mekong.parts.dto.PartReorderSuggestionDTO;
import com.mekong.parts.dto.StockStatus;
import com.mekong.parts.service.PartInventoryService;
import com.mekong.parts.service.impl.PartInventoryServiceImpl;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.ArrayList;
import java.util.List;

/**
 * REST Controller cung cấp các API tra cứu và theo dõi tồn kho phụ tùng dành cho Quản lý Kho (Inventory View).
 */
@RestController
@RequestMapping("/api/v1/parts/inventory")
public class PartInventoryController {

    private final PartInventoryService partInventoryService;

    public PartInventoryController(PartInventoryService partInventoryService) {
        this.partInventoryService = partInventoryService;
    }

    /**
     * GET /api/v1/parts/inventory
     * Tra cứu danh sách tồn kho phụ tùng với bộ lọc đa tiêu chí (trạng thái, vị trí kho, từ khóa), phân trang và sắp xếp.
     *
     * @param status   Trạng thái tồn kho: IN_STOCK, LOW_STOCK, OUT_OF_STOCK (tùy chọn)
     * @param location Vị trí kệ kho, ví dụ: KHO-A, KHO-B-44 (tùy chọn)
     * @param keyword  Từ khóa tìm kiếm theo mã SKU hoặc tên phụ tùng (tùy chọn)
     * @param page     Số trang (bắt đầu từ 0, mặc định 0)
     * @param size     Số phần tử mỗi trang (mặc định 20, tối đa 100)
     * @param sort     Tiêu chí sắp xếp (mặc định partNumber,asc)
     */
    @GetMapping
    public ResponseEntity<ApiResponse<PageResponse<PartInventoryDTO>>> getInventory(
            @RequestParam(value = "status", required = false) StockStatus status,
            @RequestParam(value = "location", required = false) String location,
            @RequestParam(value = "keyword", required = false) String keyword,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = "20") int size,
            @RequestParam(value = "sort", defaultValue = "partNumber,asc") String[] sort
    ) {
        Sort validatedSort = parseAndValidateSort(sort, "partNumber");
        Pageable pageable = PageRequest.of(page, size, validatedSort);

        Page<PartInventoryDTO> resultPage = partInventoryService.getInventory(status, location, keyword, pageable);
        PageResponse<PartInventoryDTO> response = PageResponse.from(resultPage);

        return ResponseEntity.ok(ApiResponse.ok("Tra cứu tồn kho thành công", response));
    }

    /**
     * GET /api/v1/parts/inventory/low-stock
     * Lấy danh sách phụ tùng sắp hết hàng / chạm mức an toàn phục vụ cảnh báo thiếu hụt và lập kế hoạch mua hàng.
     * Tiêu chí lọc tự động: quantity_available <= min_safety_stock.
     *
     * @param location Vị trí kệ kho (tùy chọn)
     * @param keyword  Từ khóa tìm kiếm (tùy chọn)
     * @param page     Số trang (bắt đầu từ 0, mặc định 0)
     * @param size     Số phần tử mỗi trang (mặc định 20, tối đa 100)
     * @param sort     Tiêu chí sắp xếp (mặc định quantityAvailable,asc - ưu tiên hàng còn ít nhất)
     */
    @GetMapping("/low-stock")
    public ResponseEntity<ApiResponse<PageResponse<PartInventoryDTO>>> getLowStockAlerts(
            @RequestParam(value = "location", required = false) String location,
            @RequestParam(value = "keyword", required = false) String keyword,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = "20") int size,
            @RequestParam(value = "sort", defaultValue = "quantityAvailable,asc") String[] sort
    ) {
        Sort validatedSort = parseAndValidateSort(sort, "quantityAvailable", Sort.Direction.ASC);
        Pageable pageable = PageRequest.of(page, size, validatedSort);

        Page<PartInventoryDTO> resultPage = partInventoryService.getLowStockAlerts(location, keyword, pageable);
        PageResponse<PartInventoryDTO> response = PageResponse.from(resultPage);

        return ResponseEntity.ok(ApiResponse.ok("Lấy danh sách cảnh báo tồn kho thành công", response));
    }

    /**
     * GET /api/v1/parts/inventory/reorder-suggestions
     * Lấy danh sách đề xuất đặt hàng dựa trên tồn kho tối thiểu và hàng OEM đang về.
     * Tính toán thuần đọc (Read-only), không tạo đơn đặt hàng hay tác động tồn kho.
     *
     * @param location      Vị trí kệ kho (tùy chọn)
     * @param keyword       Từ khóa tìm kiếm theo mã SKU hoặc tên phụ tùng (tùy chọn)
     * @param onlySuggested Chỉ lấy phụ tùng có số lượng đề xuất đặt > 0 (mặc định false)
     * @param page          Số trang (bắt đầu từ 0, mặc định 0)
     * @param size          Số phần tử mỗi trang (mặc định 20, tối đa 100)
     * @param sort          Tiêu chí sắp xếp (mặc định suggestedOrderQuantity,desc)
     */
    @GetMapping("/reorder-suggestions")
    public ResponseEntity<ApiResponse<PageResponse<PartReorderSuggestionDTO>>> getReorderSuggestions(
            @RequestParam(value = "location", required = false) String location,
            @RequestParam(value = "keyword", required = false) String keyword,
            @RequestParam(value = "onlySuggested", defaultValue = "false") Boolean onlySuggested,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = "20") int size,
            @RequestParam(value = "sort", defaultValue = "suggestedOrderQuantity,desc") String[] sort
    ) {
        Sort validatedSort = parseAndValidateSort(sort, "suggestedOrderQuantity", Sort.Direction.DESC);
        Pageable pageable = PageRequest.of(page, size, validatedSort);

        Page<PartReorderSuggestionDTO> resultPage = partInventoryService.getReorderSuggestions(location, keyword, onlySuggested, pageable);
        PageResponse<PartReorderSuggestionDTO> response = PageResponse.from(resultPage);

        return ResponseEntity.ok(ApiResponse.ok("Lấy danh sách đề xuất đặt hàng thành công", response));
    }

    private Sort parseAndValidateSort(String[] sortParams, String defaultProperty) {
        return parseAndValidateSort(sortParams, defaultProperty, Sort.Direction.ASC);
    }

    private Sort parseAndValidateSort(String[] sortParams, String defaultProperty, Sort.Direction defaultDirection) {
        if (sortParams == null || sortParams.length == 0) {
            return Sort.by(defaultDirection, defaultProperty);
        }

        // Trường hợp Spring MVC tách chuỗi "prop,dir" thành 2 phần tử ["prop", "asc"]
        if (sortParams.length == 2 && !sortParams[0].contains(",") && !sortParams[1].contains(",")) {
            String prop = sortParams[0].trim();
            String dirStr = sortParams[1].trim();
            validateSortProperty(prop);
            Sort.Direction direction = "desc".equalsIgnoreCase(dirStr) ? Sort.Direction.DESC : Sort.Direction.ASC;
            return Sort.by(direction, prop);
        }

        List<Sort.Order> orders = new ArrayList<>();
        for (String param : sortParams) {
            if (param == null || param.trim().isEmpty()) {
                continue;
            }
            String[] parts = param.split(",");
            String prop = parts[0].trim();
            validateSortProperty(prop);

            Sort.Direction direction = Sort.Direction.ASC;
            if (parts.length > 1 && "desc".equalsIgnoreCase(parts[1].trim())) {
                direction = Sort.Direction.DESC;
            }
            orders.add(new Sort.Order(direction, prop));
        }

        if (orders.isEmpty()) {
            return Sort.by(defaultDirection, defaultProperty);
        }

        return Sort.by(orders);
    }

    private void validateSortProperty(String property) {
        if (!PartInventoryServiceImpl.ALLOWED_SORT_PROPERTIES.contains(property)) {
            throw new IllegalArgumentException(
                    String.format("Trường sắp xếp '%s' không hợp lệ. Các trường cho phép: %s",
                            property, PartInventoryServiceImpl.ALLOWED_SORT_PROPERTIES)
            );
        }
    }
}
