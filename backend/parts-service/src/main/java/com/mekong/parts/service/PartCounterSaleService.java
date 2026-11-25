package com.mekong.parts.service;

import com.mekong.parts.dto.PageResponse;
import com.mekong.parts.dto.countersale.CounterSalePreviewRequestDTO;
import com.mekong.parts.dto.countersale.CounterSalePreviewResponseDTO;
import com.mekong.parts.dto.countersale.CounterSaleResponseDTO;
import com.mekong.parts.dto.countersale.CounterSaleSummaryResponseDTO;
import com.mekong.parts.dto.countersale.CreateCounterSaleRequestDTO;
import org.springframework.data.domain.Pageable;

import java.time.LocalDateTime;
import java.util.UUID;

/**
 * Service định nghĩa các nghiệp vụ bán lẻ phụ tùng tại quầy (POS Counter Sales).
 */
public interface PartCounterSaleService {

    /**
     * Xem trước (Preview) giỏ hàng: kiểm tra tồn khả dụng, tính giá niêm yết và tổng tiền tạm tính mà không ghi DB.
     */
    CounterSalePreviewResponseDTO previewSale(CounterSalePreviewRequestDTO request);

    /**
     * Tạo mới và xác nhận xuất kho phiếu bán lẻ phụ tùng:
     * Khóa bi quan, trừ quantity_on_hand, ghi nhận stock transaction OUTBOUND_POS trong 1 transaction duy nhất.
     */
    CounterSaleResponseDTO createSale(CreateCounterSaleRequestDTO request);

    /**
     * Tra cứu chi tiết phiếu bán lẻ theo saleId.
     */
    CounterSaleResponseDTO getSaleById(UUID saleId);

    /**
     * Tra cứu danh sách và phân trang lịch sử bán lẻ phụ tùng theo các tiêu chí lọc.
     */
    PageResponse<CounterSaleSummaryResponseDTO> getSales(UUID warehouseStaffId, UUID customerId,
                                                        LocalDateTime startDate, LocalDateTime endDate,
                                                        String search, Pageable pageable);
}
