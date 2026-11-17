package com.mekong.parts.service;

import com.mekong.parts.dto.po.PartPurchaseOrderCreateRequestDTO;
import com.mekong.parts.dto.po.PartPurchaseOrderResponseDTO;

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
}
