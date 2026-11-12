package com.mekong.parts.repository;

import com.mekong.parts.PartsServiceApplication;
import com.mekong.parts.dto.PartInventoryDTO;
import com.mekong.parts.dto.StockStatus;
import com.mekong.parts.service.PartInventoryService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.transaction.annotation.Transactional;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(classes = PartsServiceApplication.class)
@DisplayName("Integration Test: Tra cứu và Cảnh báo Tồn kho trên PostgreSQL 17 Thật")
class PartInventoryIT {

    @Autowired
    private PartInventoryService partInventoryService;

    @Test
    @Transactional(readOnly = true)
    @DisplayName("Tra cứu toàn bộ tồn kho trên 6.000 bản ghi dữ liệu thật")
    void testGetAllInventory() {
        Page<PartInventoryDTO> page = partInventoryService.getInventory(
                null, null, null, PageRequest.of(0, 20)
        );

        assertNotNull(page);
        assertEquals(6000, page.getTotalElements(), "Tổng số bản ghi tồn kho phải bằng 6.000");
        assertEquals(20, page.getContent().size(), "Mỗi trang trả về đúng 20 phần tử");

        PartInventoryDTO first = page.getContent().get(0);
        assertNotNull(first.getPartId());
        assertNotNull(first.getPartNumber());
        assertNotNull(first.getWarehouseLocation());
        assertNotNull(first.getQuantityOnHand());
        assertNotNull(first.getQuantityReserved());
        assertNotNull(first.getQuantityAvailable());
        assertNotNull(first.getStockStatus());
    }

    @Test
    @Transactional(readOnly = true)
    @DisplayName("Tra cứu phụ tùng sắp hết hàng getLowStockAlerts khớp chính xác 188 bản ghi trên database thật")
    void testGetLowStockAlerts() {
        Page<PartInventoryDTO> alerts = partInventoryService.getLowStockAlerts(
                null, null, PageRequest.of(0, 50, Sort.by(Sort.Direction.ASC, "quantityAvailable"))
        );

        assertNotNull(alerts);
        assertEquals(188, alerts.getTotalElements(), "Số lượng phụ tùng cảnh báo thiếu hụt phải đúng 188");
        assertFalse(alerts.getContent().isEmpty());

        for (PartInventoryDTO item : alerts.getContent()) {
            assertTrue(item.getQuantityAvailable() <= item.getMinSafetyStock(),
                    "Mỗi phần tử cảnh báo phải có quantityAvailable <= minSafetyStock");
            assertTrue(item.getStockStatus() == StockStatus.LOW_STOCK || item.getStockStatus() == StockStatus.OUT_OF_STOCK,
                    "Trạng thái phải là LOW_STOCK hoặc OUT_OF_STOCK");
        }
    }

    @Test
    @Transactional(readOnly = true)
    @DisplayName("Lọc theo trạng thái LOW_STOCK trả về đúng 188 bản ghi")
    void testFilterByLowStockStatus() {
        Page<PartInventoryDTO> page = partInventoryService.getInventory(
                StockStatus.LOW_STOCK, null, null, PageRequest.of(0, 20)
        );

        assertEquals(188, page.getTotalElements());
        for (PartInventoryDTO item : page.getContent()) {
            assertEquals(StockStatus.LOW_STOCK, item.getStockStatus());
        }
    }

    @Test
    @Transactional(readOnly = true)
    @DisplayName("Lọc theo trạng thái IN_STOCK trả về đúng 5.812 bản ghi")
    void testFilterByInStockStatus() {
        Page<PartInventoryDTO> page = partInventoryService.getInventory(
                StockStatus.IN_STOCK, null, null, PageRequest.of(0, 20)
        );

        assertEquals(5812, page.getTotalElements(), "Số lượng phụ tùng còn đủ tồn kho phải là 5.812");
        for (PartInventoryDTO item : page.getContent()) {
            assertEquals(StockStatus.IN_STOCK, item.getStockStatus());
        }
    }

    @Test
    @Transactional(readOnly = true)
    @DisplayName("Lọc theo vị trí kho location KHO-A trả về các bản ghi chứa KHO-A")
    void testFilterByWarehouseLocation() {
        Page<PartInventoryDTO> page = partInventoryService.getInventory(
                null, "KHO-A", null, PageRequest.of(0, 20)
        );

        assertTrue(page.getTotalElements() > 0);
        for (PartInventoryDTO item : page.getContent()) {
            assertTrue(item.getWarehouseLocation().contains("KHO-A"));
        }
    }

    @Test
    @Transactional(readOnly = true)
    @DisplayName("Tìm kiếm theo từ khóa keyword Camry")
    void testSearchByKeyword() {
        Page<PartInventoryDTO> page = partInventoryService.getInventory(
                null, null, "Camry", PageRequest.of(0, 20)
        );

        assertTrue(page.getTotalElements() > 0);
        for (PartInventoryDTO item : page.getContent()) {
            assertTrue(item.getPartName().toLowerCase().contains("camry") ||
                    item.getPartNumber().toLowerCase().contains("camry"));
        }
    }

    @Test
    @Transactional(readOnly = true)
    @DisplayName("Sắp xếp theo số lượng khả dụng quantityAvailable ASC")
    void testSortByQuantityAvailableAsc() {
        Page<PartInventoryDTO> page = partInventoryService.getInventory(
                null, null, null, PageRequest.of(0, 20, Sort.by(Sort.Direction.ASC, "quantityAvailable"))
        );

        assertEquals(20, page.getContent().size());
        int prev = -1;
        for (PartInventoryDTO item : page.getContent()) {
            assertTrue(item.getQuantityAvailable() >= prev, "Số khả dụng phải tăng dần");
            prev = item.getQuantityAvailable();
        }
    }
}
