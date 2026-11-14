package com.mekong.parts.dto;

/**
 * Trạng thái tồn kho của phụ tùng:
 * - IN_STOCK: Còn hàng (quantityAvailable > minSafetyStock)
 * - LOW_STOCK: Tồn kho thấp, chạm hoặc dưới mức an toàn (0 < quantityAvailable <= minSafetyStock)
 * - OUT_OF_STOCK: Hết hàng (quantityAvailable <= 0)
 * - NO_INVENTORY_RECORD: Chưa có bản ghi khởi tạo kho
 */
public enum StockStatus {
    IN_STOCK,
    LOW_STOCK,
    OUT_OF_STOCK,
    NO_INVENTORY_RECORD
}
