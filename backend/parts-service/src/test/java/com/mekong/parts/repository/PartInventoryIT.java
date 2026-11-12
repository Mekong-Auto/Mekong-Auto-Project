package com.mekong.parts.repository;

import com.mekong.parts.PartsServiceApplication;
import com.mekong.parts.dto.PartInventoryDTO;
import com.mekong.parts.dto.StockStatus;
import com.mekong.parts.entity.Part;
import com.mekong.parts.entity.PartInventory;
import com.mekong.parts.service.PartInventoryService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(classes = PartsServiceApplication.class)
@DisplayName("Integration Test: Tra cứu và Cảnh báo Tồn kho trên PostgreSQL 17 Thật")
class PartInventoryIT {

    @Autowired
    private PartInventoryService partInventoryService;

    @Autowired
    private PartRepository partRepository;

    @Autowired
    private PartInventoryRepository partInventoryRepository;

    private Part createAndSavePart(String prefix, int safetyStock) {
        String uniqueCode = prefix + "-" + UUID.randomUUID().toString().substring(0, 8);
        return partRepository.saveAndFlush(Part.builder()
                .partNumber(uniqueCode)
                .partName("[IT Test] " + uniqueCode)
                .unit("Cái")
                .unitCost(new BigDecimal("100000.00"))
                .retailPrice(new BigDecimal("150000.00"))
                .warrantyMonths((short) 12)
                .minSafetyStock(safetyStock)
                .build());
    }

    private PartInventory createAndSaveInventory(UUID partId, String location, int onHand, int reserved) {
        return partInventoryRepository.saveAndFlush(PartInventory.builder()
                .partId(partId)
                .warehouseLocation(location)
                .quantityOnHand(onHand)
                .quantityReserved(reserved)
                .build());
    }

    @Test
    @Transactional
    @DisplayName("Tra cứu toàn bộ tồn kho với dữ liệu test cô lập")
    void testGetAllInventory() {
        Part part = createAndSavePart("ALL-INV", 5);
        createAndSaveInventory(part.getPartId(), "KHO-IT-ALL", 20, 2);

        Page<PartInventoryDTO> page = partInventoryService.getInventory(
                null, null, null, PageRequest.of(0, 20)
        );

        assertNotNull(page);
        assertTrue(page.getTotalElements() >= 1, "Tổng số bản ghi tồn kho phải >= 1");
        assertFalse(page.getContent().isEmpty());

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
    @Transactional
    @DisplayName("Tra cứu phụ tùng sắp hết hàng getLowStockAlerts khớp điều kiện available <= minSafetyStock")
    void testGetLowStockAlerts() {
        Part lowStockPart = createAndSavePart("LOW-ALERT", 10);
        createAndSaveInventory(lowStockPart.getPartId(), "KHO-IT-LOW", 8, 2); // available = 6 <= 10

        Page<PartInventoryDTO> alerts = partInventoryService.getLowStockAlerts(
                "KHO-IT-LOW", null, PageRequest.of(0, 50, Sort.by(Sort.Direction.ASC, "quantityAvailable"))
        );

        assertNotNull(alerts);
        assertEquals(1, alerts.getTotalElements(), "Phải tìm thấy đúng 1 bản ghi cảnh báo tồn kho với vị trí KHO-IT-LOW");
        PartInventoryDTO item = alerts.getContent().get(0);

        assertEquals(lowStockPart.getPartNumber(), item.getPartNumber());
        assertTrue(item.getQuantityAvailable() <= item.getMinSafetyStock(),
                "Phần tử cảnh báo phải có quantityAvailable <= minSafetyStock");
        assertEquals(StockStatus.LOW_STOCK, item.getStockStatus());
    }

    @Test
    @Transactional
    @DisplayName("Lọc theo trạng thái LOW_STOCK trả về bản ghi có trạng thái LOW_STOCK")
    void testFilterByLowStockStatus() {
        Part lowPart = createAndSavePart("STATUS-LOW", 15);
        createAndSaveInventory(lowPart.getPartId(), "KHO-IT-STATUS-LOW", 12, 2); // available = 10 <= 15

        Page<PartInventoryDTO> page = partInventoryService.getInventory(
                StockStatus.LOW_STOCK, "KHO-IT-STATUS-LOW", null, PageRequest.of(0, 20)
        );

        assertEquals(1, page.getTotalElements());
        assertEquals(lowPart.getPartNumber(), page.getContent().get(0).getPartNumber());
        assertEquals(StockStatus.LOW_STOCK, page.getContent().get(0).getStockStatus());
    }

    @Test
    @Transactional
    @DisplayName("Lọc theo trạng thái IN_STOCK trả về bản ghi có trạng thái IN_STOCK")
    void testFilterByInStockStatus() {
        Part inPart = createAndSavePart("STATUS-IN", 5);
        createAndSaveInventory(inPart.getPartId(), "KHO-IT-STATUS-IN", 50, 5); // available = 45 > 5

        Page<PartInventoryDTO> page = partInventoryService.getInventory(
                StockStatus.IN_STOCK, "KHO-IT-STATUS-IN", null, PageRequest.of(0, 20)
        );

        assertEquals(1, page.getTotalElements());
        assertEquals(inPart.getPartNumber(), page.getContent().get(0).getPartNumber());
        assertEquals(StockStatus.IN_STOCK, page.getContent().get(0).getStockStatus());
    }

    @Test
    @Transactional
    @DisplayName("Lọc theo vị trí kho location trả về chính xác bản ghi tại vị trí đó")
    void testFilterByWarehouseLocation() {
        Part part = createAndSavePart("LOC-TEST", 5);
        String uniqueLocation = "KHO-UNIQUE-" + UUID.randomUUID().toString().substring(0, 6);
        createAndSaveInventory(part.getPartId(), uniqueLocation, 30, 0);

        Page<PartInventoryDTO> page = partInventoryService.getInventory(
                null, uniqueLocation, null, PageRequest.of(0, 20)
        );

        assertEquals(1, page.getTotalElements());
        assertEquals(uniqueLocation, page.getContent().get(0).getWarehouseLocation());
    }

    @Test
    @Transactional
    @DisplayName("Tìm kiếm theo từ khóa keyword trả về đúng bản ghi có chứa từ khóa")
    void testSearchByKeyword() {
        String keyword = "KEYWORD-" + UUID.randomUUID().toString().substring(0, 6);
        Part part = createAndSavePart(keyword, 5);
        createAndSaveInventory(part.getPartId(), "KHO-IT-KEYWORD", 10, 0);

        Page<PartInventoryDTO> page = partInventoryService.getInventory(
                null, null, keyword, PageRequest.of(0, 20)
        );

        assertEquals(1, page.getTotalElements());
        assertEquals(part.getPartNumber(), page.getContent().get(0).getPartNumber());
    }

    @Test
    @Transactional
    @DisplayName("Sắp xếp theo số lượng khả dụng quantityAvailable ASC")
    void testSortByQuantityAvailableAsc() {
        String batch = "SORT-" + UUID.randomUUID().toString().substring(0, 6);
        Part partA = createAndSavePart(batch + "-A", 5);
        Part partB = createAndSavePart(batch + "-B", 5);

        createAndSaveInventory(partA.getPartId(), "KHO-SORT-A", 10, 0); // available = 10
        createAndSaveInventory(partB.getPartId(), "KHO-SORT-B", 25, 0); // available = 25

        Page<PartInventoryDTO> page = partInventoryService.getInventory(
                null, null, batch, PageRequest.of(0, 20, Sort.by(Sort.Direction.ASC, "quantityAvailable"))
        );

        assertEquals(2, page.getTotalElements());
        assertEquals(partA.getPartNumber(), page.getContent().get(0).getPartNumber());
        assertEquals(10, page.getContent().get(0).getQuantityAvailable());
        assertEquals(partB.getPartNumber(), page.getContent().get(1).getPartNumber());
        assertEquals(25, page.getContent().get(1).getQuantityAvailable());
    }
}
