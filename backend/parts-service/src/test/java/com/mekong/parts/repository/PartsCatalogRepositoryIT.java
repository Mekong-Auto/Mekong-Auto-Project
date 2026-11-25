package com.mekong.parts.repository;

import com.mekong.parts.PartsServiceApplication;
import com.mekong.parts.dto.PartCommercialStatus;
import com.mekong.parts.dto.PartReservationStatus;
import com.mekong.parts.entity.Part;
import com.mekong.parts.entity.PartInventory;
import com.mekong.parts.entity.PartReservation;
import com.mekong.parts.entity.PartReservationItem;
import com.mekong.parts.entity.PartStockTransaction;
import jakarta.persistence.EntityManager;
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

    @Autowired
    private PartStockTransactionRepository partStockTransactionRepository;

    @Autowired
    private PartReservationRepository partReservationRepository;

    @Autowired
    private EntityManager entityManager;

    @Autowired
    private org.springframework.transaction.PlatformTransactionManager transactionManager;

    @Test
    @DisplayName("Kiểm tra lưu trạng thái qua Transaction Commit thực sự (không có rollback, commit sang transaction khác)")
    void testPartStatus_committedAcrossTransactions() {
        org.springframework.transaction.support.TransactionTemplate txTemplate =
                new org.springframework.transaction.support.TransactionTemplate(transactionManager);

        String testPartNumber = "COMMIT-TX-" + UUID.randomUUID().toString().substring(0, 8);

        // Transaction 1: Lưu phụ tùng ACTIVE và commit thực sự vào PostgreSQL
        UUID partId = txTemplate.execute(status -> {
            Part p = Part.builder()
                    .partNumber(testPartNumber)
                    .partName("Phụ tùng kiểm tra commit nhiều transaction")
                    .unit("Cái")
                    .unitCost(new BigDecimal("100000.00"))
                    .retailPrice(new BigDecimal("150000.00"))
                    .status(PartCommercialStatus.ACTIVE)
                    .build();
            return partRepository.save(p).getPartId();
        });
        assertNotNull(partId);

        try {
            // Transaction 2: Đọc lại từ transaction độc lập, cập nhật DISCONTINUED và commit
            txTemplate.executeWithoutResult(status -> {
                Part p = partRepository.findById(partId).orElseThrow();
                assertEquals(PartCommercialStatus.ACTIVE, p.getStatus());
                p.setStatus(PartCommercialStatus.DISCONTINUED);
                partRepository.save(p);
            });

            // Transaction 3: Mở một transaction hoàn toàn mới và đọc lại từ PostgreSQL
            txTemplate.executeWithoutResult(status -> {
                Part p = partRepository.findById(partId).orElseThrow();
                assertEquals(PartCommercialStatus.DISCONTINUED, p.getStatus(),
                        "Trạng thái DISCONTINUED phải được commit thành công và tồn tại bền vững qua các transaction độc lập");
            });
        } finally {
            // Dọn dẹp bản ghi test sau khi commit
            txTemplate.executeWithoutResult(status -> {
                partRepository.findById(partId).ifPresent(partRepository::delete);
            });
        }
    }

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
        assertEquals(PartCommercialStatus.ACTIVE, found.get().getStatus(), "Trạng thái mặc định phải là ACTIVE");

        assertTrue(partRepository.existsByPartNumber(testPartNumber));
    }

    @Test
    @Transactional
    @DisplayName("Kiểm tra persistence roundtrip: ACTIVE sang DISCONTINUED, flush, clear cache và query lại từ PostgreSQL")
    void testPartStatus_persistenceRoundTrip() {
        String testPartNumber = "ROUNDTRIP-" + UUID.randomUUID().toString().substring(0, 8);
        Part part = Part.builder()
                .partNumber(testPartNumber)
                .partName("Phụ tùng kiểm tra roundtrip")
                .unit("Cái")
                .unitCost(new BigDecimal("200000.00"))
                .retailPrice(new BigDecimal("280000.00"))
                .status(PartCommercialStatus.ACTIVE)
                .build();

        Part saved = partRepository.saveAndFlush(part);
        assertEquals(PartCommercialStatus.ACTIVE, saved.getStatus());

        // Cập nhật trạng thái thành DISCONTINUED
        saved.setStatus(PartCommercialStatus.DISCONTINUED);
        partRepository.saveAndFlush(saved);

        // Xóa sạch First-Level Cache của Hibernate EntityManager
        entityManager.clear();

        // Query trực tiếp từ PostgreSQL thật
        Optional<Part> reloaded = partRepository.findById(saved.getPartId());
        assertTrue(reloaded.isPresent());
        assertEquals(PartCommercialStatus.DISCONTINUED, reloaded.get().getStatus(),
                "Trạng thái DISCONTINUED phải được lưu trữ bền vững trong PostgreSQL và không bị mất sau khi clear session cache");
    }

    @Test
    @Transactional
    @DisplayName("Kiểm tra lọc ACTIVE và DISCONTINUED ở tầng CSDL với phân trang nhiều trang")
    void testPartStatus_databaseFilteringAndPagination() {
        String uniqueSuffix = UUID.randomUUID().toString().substring(0, 6);

        // Tạo 3 phụ tùng DISCONTINUED và 2 phụ tùng ACTIVE với cùng prefix tìm kiếm
        for (int i = 1; i <= 3; i++) {
            partRepository.saveAndFlush(Part.builder()
                    .partNumber("FILTER-DISC-" + i + "-" + uniqueSuffix)
                    .partName("Phụ tùng ngừng bán " + uniqueSuffix + " " + i)
                    .unit("Cái")
                    .unitCost(new BigDecimal("100000.00"))
                    .retailPrice(new BigDecimal("150000.00"))
                    .status(PartCommercialStatus.DISCONTINUED)
                    .build());
        }

        for (int i = 1; i <= 2; i++) {
            partRepository.saveAndFlush(Part.builder()
                    .partNumber("FILTER-ACT-" + i + "-" + uniqueSuffix)
                    .partName("Phụ tùng đang bán " + uniqueSuffix + " " + i)
                    .unit("Cái")
                    .unitCost(new BigDecimal("100000.00"))
                    .retailPrice(new BigDecimal("150000.00"))
                    .status(PartCommercialStatus.ACTIVE)
                    .build());
        }

        // 1. Lọc theo keyword + status = DISCONTINUED, phân trang size=2 (tổng 3 bản ghi -> 2 trang)
        Page<Part> page0 = partRepository.searchByKeywordAndStatus(uniqueSuffix, PartCommercialStatus.DISCONTINUED, PageRequest.of(0, 2));
        assertEquals(3, page0.getTotalElements(), "Tổng số bản ghi DISCONTINUED phải là 3");
        assertEquals(2, page0.getTotalPages(), "Tổng số trang phải là 2 (size=2)");
        assertEquals(2, page0.getContent().size(), "Trang 0 phải chứa đúng 2 bản ghi");
        assertTrue(page0.getContent().stream().allMatch(p -> p.getStatus() == PartCommercialStatus.DISCONTINUED));

        // 2. Trang 1 size=2 (chứa 1 bản ghi còn lại)
        Page<Part> page1 = partRepository.searchByKeywordAndStatus(uniqueSuffix, PartCommercialStatus.DISCONTINUED, PageRequest.of(1, 2));
        assertEquals(1, page1.getContent().size(), "Trang 1 phải chứa đúng 1 bản ghi");
        assertEquals(PartCommercialStatus.DISCONTINUED, page1.getContent().get(0).getStatus());

        // 3. Lọc theo keyword + status = ACTIVE (tổng 2 bản ghi)
        Page<Part> activePage = partRepository.searchByKeywordAndStatus(uniqueSuffix, PartCommercialStatus.ACTIVE, PageRequest.of(0, 10));
        assertEquals(2, activePage.getTotalElements(), "Tổng số bản ghi ACTIVE phải là 2");
        assertTrue(activePage.getContent().stream().allMatch(p -> p.getStatus() == PartCommercialStatus.ACTIVE));
    }

    @Test
    @Transactional
    @DisplayName("Kiểm tra bảo toàn inventory, reservation và stock transaction khi phụ tùng chuyển DISCONTINUED")
    void testDiscontinuePart_preservesInventoryAndTransactions() {
        String uniqueSuffix = UUID.randomUUID().toString().substring(0, 6);
        Part part = partRepository.saveAndFlush(Part.builder()
                .partNumber("PRESERVE-" + uniqueSuffix)
                .partName("Phụ tùng bảo toàn lịch sử")
                .unit("Cái")
                .unitCost(new BigDecimal("500000.00"))
                .retailPrice(new BigDecimal("700000.00"))
                .build());

        // 1. Tạo tồn kho
        PartInventory inv = partInventoryRepository.saveAndFlush(PartInventory.builder()
                .partId(part.getPartId())
                .warehouseLocation("KHO-TEST-PRES")
                .quantityOnHand(10)
                .quantityReserved(2)
                .build());

        // 2. Tạo giao dịch nhập kho
        PartStockTransaction tx = partStockTransactionRepository.saveAndFlush(PartStockTransaction.builder()
                .partId(part.getPartId())
                .transactionType(PartStockTransaction.TYPE_INBOUND_MANUAL)
                .quantityChanged(10)
                .unitCost(new BigDecimal("500000.00"))
                .balanceQuantity(10)
                .balanceUnitCost(new BigDecimal("500000.00"))
                .build());

        // 3. Tạo đặt trước
        UUID jobCardId = UUID.randomUUID();
        UUID quoteId = UUID.randomUUID();
        java.time.LocalDateTime now = java.time.LocalDateTime.now();
        PartReservation res = PartReservation.builder()
                .jobCardId(jobCardId)
                .quotationId(quoteId)
                .quotationVersion(1)
                .status(PartReservationStatus.ACTIVE)
                .createdAt(now)
                .build();
        PartReservationItem resItem = PartReservationItem.builder()
                .reservation(res)
                .partId(part.getPartId())
                .partNumber(part.getPartNumber())
                .quantityReserved(2)
                .quantityIssued(0)
                .createdAt(now)
                .build();
        res.addItem(resItem);
        PartReservation savedRes = partReservationRepository.saveAndFlush(res);

        // 4. Ngừng kinh doanh phụ tùng (Soft Delete)
        part.setStatus(PartCommercialStatus.DISCONTINUED);
        partRepository.saveAndFlush(part);
        entityManager.clear();

        // 5. Kiểm tra toàn bộ dữ liệu phụ tùng, tồn kho, lịch sử và đặt trước vẫn nguyên vẹn
        Part reloadedPart = partRepository.findById(part.getPartId()).orElseThrow();
        assertEquals(PartCommercialStatus.DISCONTINUED, reloadedPart.getStatus());

        PartInventory reloadedInv = partInventoryRepository.findByPartId(part.getPartId()).orElseThrow();
        assertEquals(10, reloadedInv.getQuantityOnHand());
        assertEquals(2, reloadedInv.getQuantityReserved());

        Optional<PartStockTransaction> reloadedTx = partStockTransactionRepository.findById(tx.getTransactionId());
        assertTrue(reloadedTx.isPresent());
        assertEquals(part.getPartId(), reloadedTx.get().getPartId());

        Optional<PartReservation> reloadedRes = partReservationRepository.findById(savedRes.getReservationId());
        assertTrue(reloadedRes.isPresent());
        assertEquals(1, reloadedRes.get().getItems().size());
        assertEquals(part.getPartId(), reloadedRes.get().getItems().get(0).getPartId());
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
