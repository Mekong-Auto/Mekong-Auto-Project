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
                .warrantyMonths(12)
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
        assertTrue(page.getSize() == 10, "Kích thước trang phải là 10");
        assertTrue(page.getTotalElements() >= 0, "Tổng số lượng bản ghi >= 0");

        Page<Part> searchPage = partRepository.findByPartNameContainingIgnoreCase("Brake", PageRequest.of(0, 5));
        assertNotNull(searchPage, "Kết quả tìm kiếm không được null");
    }

    @Test
    @DisplayName("Kiểm tra đọc dữ liệu nếu môi trường có sẵn dữ liệu (Local 6000 phụ tùng)")
    void testReadRealDataWhenAvailable() {
        long totalParts = partRepository.count();
        if (totalParts > 0) {
            // Môi trường Local đã import 6000 phụ tùng
            Optional<Part> sample = partRepository.findByPartNumber("PT-000001");
            assertTrue(sample.isPresent(), "Phụ tùng PT-000001 phải tồn tại trên database local");
            assertNotNull(sample.get().getPartId());
            assertNotNull(sample.get().getPartName());
            assertTrue(sample.get().getRetailPrice().compareTo(sample.get().getUnitCost()) >= 0);

            Optional<PartInventory> inventorySample = partInventoryRepository.findByPartId(sample.get().getPartId());
            assertTrue(inventorySample.isPresent(), "Tồn kho của PT-000001 phải tồn tại");
            assertNotNull(inventorySample.get().getWarehouseLocation());
            assertTrue(inventorySample.get().getQuantityOnHand() >= inventorySample.get().getQuantityReserved());
        }
    }
}
