package com.mekong.parts.service;

import com.mekong.parts.dto.PartInventoryDTO;
import com.mekong.parts.dto.StockStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

/**
 * Hợp đồng nghiệp vụ tra cứu và theo dõi tồn kho phụ tùng.
 */
public interface PartInventoryService {

    /**
     * Tra cứu danh sách tồn kho phụ tùng có phân trang, lọc theo trạng thái, vị trí kho và từ khóa.
     *
     * @param status   Trạng thái tồn kho (IN_STOCK, LOW_STOCK, OUT_OF_STOCK) (tùy chọn)
     * @param location Vị trí kho lưu trữ (tùy chọn)
     * @param keyword  Từ khóa tìm kiếm theo mã SKU hoặc tên phụ tùng (tùy chọn)
     * @param pageable Cấu hình phân trang và sắp xếp
     * @return Trang kết quả chứa danh sách DTO tồn kho phụ tùng
     */
    Page<PartInventoryDTO> getInventory(StockStatus status, String location, String keyword, Pageable pageable);

    /**
     * Lấy danh sách phụ tùng sắp hết hàng / chạm mức an toàn phục vụ cảnh báo và lập kế hoạch mua hàng.
     * Tiêu chí: quantity_available <= min_safety_stock.
     *
     * @param location Vị trí kho lưu trữ (tùy chọn)
     * @param keyword  Từ khóa tìm kiếm theo mã SKU hoặc tên phụ tùng (tùy chọn)
     * @param pageable Cấu hình phân trang và sắp xếp (mặc định ưu tiên số khả dụng ít nhất lên đầu)
     * @return Trang kết quả chứa danh sách DTO phụ tùng đang thiếu hụt
     */
    Page<PartInventoryDTO> getLowStockAlerts(String location, String keyword, Pageable pageable);
}
