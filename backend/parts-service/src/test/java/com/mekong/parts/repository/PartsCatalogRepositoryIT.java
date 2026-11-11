package com.mekong.parts.repository;

import com.mekong.parts.PartsServiceApplication;
import com.mekong.parts.entity.Part;
import com.mekong.parts.entity.PartInventory;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(classes = PartsServiceApplication.class)
class PartsCatalogRepositoryIT {

    @Autowired
    private PartRepository partRepository;

    @Autowired
    private PartInventoryRepository partInventoryRepository;

    @Test
    @DisplayName("Kiểm tra PartRepository và PartInventoryRepository được Spring Boot inject thành công")
    void repositoriesLoaded() {
        assertNotNull(partRepository, "PartRepository phải được khởi tạo");
        assertNotNull(partInventoryRepository, "PartInventoryRepository phải được khởi tạo");
    }

    @Test
    @Transactional
    @DisplayName("Kiểm tra mapping Part Entity: lưu và truy vấn trong transaction cô lập (tự động rollback)")
    void testSaveAndQueryPartIsolated() {
        String testPartNumber = "TEST-" + UUID.randomUUID().toString().substring(0, 8);
        Part newPart = Part.builder()
                .partNumber(testPartNumber)
                .partName("[Test] Phụ tùng kiểm thử tự động")
                .unit("Cái")
                .unitCost(new BigDecimal("150000.00"))
                .retailPrice(new BigDecimal("210000.00"))
                .warrantyMonths((short) 12)
                .minSafetyStock(5)
                .build();

        Part saved = partRepository.saveAndFlush(newPart);
        assertNotNull(saved.getPartId(), "part_id phải được PostgreSQL tự động sinh (UUID)");

        Optional<Part> found = partRepository.findByPartNumber(testPartNumber);
        assertTrue(found.isPresent(), "Phải tìm thấy phụ tùng theo part_number vừa lưu");
        assertEquals("[Test] Phụ tùng kiểm thử tự động", found.get().getPartName());
        assertEquals(new BigDecimal("150000.00"), found.get().getUnitCost());
        assertEquals(new BigDecimal("210000.00"), found.get().getRetailPrice());
        assertEquals((short) 12, found.get().getWarrantyMonths());
        assertEquals(5, found.get().getMinSafetyStock());

        assertTrue(partRepository.existsByPartNumber(testPartNumber));
    }

    @Test
    @Transactional
    @DisplayName("Kiểm tra mapping PartInventory Entity: lưu và truy vấn trong transaction cô lập (tự động rollback)")
    void testSaveAndQueryPartInventoryIsolated() {
        UUID testPartId = UUID.randomUUID();
        PartInventory newInventory = PartInventory.builder()
                .partId(testPartId)
                .warehouseLocation("KHO-TEST-B1")
                .quantityOnHand(100)
                .quantityReserved(10)
                .build();

        PartInventory saved = partInventoryRepository.saveAndFlush(newInventory);
        assertNotNull(saved.getInventoryId(), "inventory_id phải được tự động sinh (Identity sequence)");

        Optional<PartInventory> found = partInventoryRepository.findByPartId(testPartId);
        assertTrue(found.isPresent(), "Phải tìm thấy tồn kho theo part_id vừa lưu");
        assertEquals("KHO-TEST-B1", found.get().getWarehouseLocation());
        assertEquals(100, found.get().getQuantityOnHand());
        assertEquals(10, found.get().getQuantityReserved());

        assertTrue(partInventoryRepository.existsByPartId(testPartId));
    }

    @Test
    @DisplayName("Kiểm tra truy vấn phân trang qua Spring Data JPA hoạt động ổn định")
    void testPaginationQuery() {
        Page<Part> page = partRepository.findAll(PageRequest.of(0, 10));
        assertNotNull(page, "Kết quả phân trang không được null");
        assertEquals(10, page.getSize(), "Kích thước trang phải là 10");
        assertTrue(page.getTotalElements() >= 0, "Tổng số lượng bản ghi >= 0");

        Page<Part> searchPage = partRepository.findByPartNameContainingIgnoreCase("Brake", PageRequest.of(0, 5));
        assertNotNull(searchPage, "Kết quả tìm kiếm không được null");
    }

    @Test
    @Transactional
    @DisplayName("Kiểm tra batch query findByPartIdIn chống N+1 query và searchByKeyword trong transaction cô lập")
    void testBatchInventoryAndKeywordSearchIsolated() {
        // Tạo 2 bản ghi phụ tùng cô lập
        String uniqueSuffix = UUID.randomUUID().toString().substring(0, 6);
        Part p1 = partRepository.saveAndFlush(Part.builder()
                .partNumber("BATCH-1-" + uniqueSuffix)
                .partName("Lọc gió Toyota " + uniqueSuffix)
                .unit("Cái")
                .unitCost(new BigDecimal("120000.00"))
                .retailPrice(new BigDecimal("180000.00"))
                .warrantyMonths((short) 6)
                .minSafetyStock(5)
                .build());

        Part p2 = partRepository.saveAndFlush(Part.builder()
                .partNumber("BATCH-2-" + uniqueSuffix)
                .partName("Bugi Denso " + uniqueSuffix)
                .unit("Cái")
                .unitCost(new BigDecimal("80000.00"))
                .retailPrice(new BigDecimal("120000.00"))
                .warrantyMonths((short) 12)
                .minSafetyStock(10)
                .build());

        // Tạo tồn kho cho p1
        partInventoryRepository.saveAndFlush(PartInventory.builder()
                .partId(p1.getPartId())
                .warehouseLocation("KHO-BATCH-A")
                .quantityOnHand(30)
                .quantityReserved(5)
                .build());

        // 1. Kiểm tra batch query findByPartIdIn
        List<PartInventory> batchInventories = partInventoryRepository.findByPartIdIn(List.of(p1.getPartId(), p2.getPartId()));
        assertNotNull(batchInventories);
        assertEquals(1, batchInventories.size(), "Chỉ có p1 có bản ghi tồn kho");
        assertEquals(p1.getPartId(), batchInventories.get(0).getPartId());

        // 2. Kiểm tra searchByKeyword (tìm theo suffix duy nhất)
        Page<Part> searchResult = partRepository.searchByKeyword(uniqueSuffix, PageRequest.of(0, 10));
        assertEquals(2, searchResult.getTotalElements(), "Phải tìm thấy đúng 2 phụ tùng vừa tạo với suffix duy nhất");
    }
}
