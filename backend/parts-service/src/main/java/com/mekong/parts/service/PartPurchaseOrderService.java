package com.mekong.parts.service;

import com.mekong.parts.dto.PartPurchaseOrderStatus;
import com.mekong.parts.dto.po.PartPurchaseOrderCreateRequestDTO;
import com.mekong.parts.dto.po.PartPurchaseOrderReceiveRequestDTO;
import com.mekong.parts.dto.po.PartPurchaseOrderReceiveResponseDTO;
import com.mekong.parts.dto.po.PartPurchaseOrderResponseDTO;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.time.LocalDate;
import java.util.UUID;

/**
 * Service xử lý nghiệp vụ Đơn mua hàng phụ tùng từ nhà máy OEM (OEM Purchase Orders)
 * phục vụ bổ sung tồn kho đại lý 3S (Stock Replenishment).
 */
public interface PartPurchaseOrderService {

    /**
     * Tạo đơn mua hàng phụ tùng từ hãng OEM để bổ sung kho đại lý (Giai đoạn 1).
     *
     * @param request Dữ liệu yêu cầu tạo đơn
     * @return DTO phản hồi đơn mua hàng đã tạo
     */
    PartPurchaseOrderResponseDTO createPurchaseOrder(PartPurchaseOrderCreateRequestDTO request);

    /**
     * Tra cứu danh sách đơn mua hàng OEM bổ sung kho đại lý (Giai đoạn 2).
     * Phân trang và hỗ trợ lọc theo trạng thái và khoảng ngày tạo.
     * Tách biệt cấp đơn hoàn toàn khỏi Backorder Job Card xưởng.
     *
     * @param status Trạng thái đơn (DRAFT, ORDERED_FACTORY, IN_TRANSIT, RECEIVED), có thể null
     * @param fromDate Từ ngày tạo (inclusive), có thể null
     * @param toDate Đến ngày tạo (inclusive), có thể null
     * @param pageable Tham số phân trang và sắp xếp
     * @return Trang danh sách đơn mua hàng OEM
     */
    Page<PartPurchaseOrderResponseDTO> getPurchaseOrders(PartPurchaseOrderStatus status,
                                                        LocalDate fromDate,
                                                        LocalDate toDate,
                                                        Pageable pageable);

    /**
     * Tra cứu chi tiết một đơn mua hàng OEM bổ sung kho theo mã poId (Giai đoạn 2).
     * Bao gồm thông tin đơn và tiến độ nhận từng dòng phụ tùng (quantityOrdered, quantityReceived, quantityPending).
     *
     * @param poId Mã định danh duy nhất của đơn mua hàng
     * @return DTO phản hồi chi tiết đơn mua hàng
     * @throws com.mekong.parts.common.exception.ResourceNotFoundException nếu không tìm thấy hoặc nếu poId thuộc Backorder
     */
    PartPurchaseOrderResponseDTO getPurchaseOrderById(UUID poId);

    /**
     * Nhận hàng từ nhà máy OEM về kho bổ sung tồn kho đại lý 3S (Stock Replenishment Goods Receipt).
     * Hỗ trợ nhận từng phần (Partial Receive) hoặc toàn phần, cập nhật tồn kho vật lý quantity_on_hand,
     * tính toán giá vốn bình quân gia quyền theo StockCostCalculator, ghi nhật ký part_stock_transactions,
     * bảo đảm an toàn Concurrency, Idempotency Retry và Deadlock Prevention.
     *
     * @param poId Mã đơn mua hàng OEM
     * @param request Dữ liệu nhận hàng chi tiết
     * @return DTO phản hồi kết quả nhận hàng
     */
    PartPurchaseOrderReceiveResponseDTO receivePurchaseOrder(UUID poId, PartPurchaseOrderReceiveRequestDTO request);
}

