package com.mekong.parts.repository;

import com.mekong.parts.PartsServiceApplication;
import com.mekong.parts.entity.Part;
import com.mekong.parts.entity.PartInventory;
import com.mekong.parts.entity.PartStockTransaction;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(classes = PartsServiceApplication.class)
@DisplayName("Integration Test: Pessimistic Write Lock & Stock Transaction cho Nhập kho Phụ tùng")
class StockInboundRepositoryLockIT {

    @Autowired
    private PartRepository partRepository;

    @Autowired
    private PartInventoryRepository partInventoryRepository;

    @Autowired
    private PartStockTransactionRepository partStockTransactionRepository;

    @Test
    @Transactional
    @DisplayName("Kiểm tra findByIdForUpdate trên PartRepository khóa bản ghi thành công trong transaction")
    void testPartFindByIdForUpdate() {
        String uniquePartNumber = "LOCK-PART-" + UUID.randomUUID().toString().substring(0, 8);
        Part part = Part.builder()
                .partNumber(uniquePartNumber)
                .partName("[Lock Test] Phụ tùng kiểm thử Pessimistic Lock")
                .unit("Cái")
                .unitCost(new BigDecimal("100000.00"))
                .retailPrice(new BigDecimal("150000.00"))
                .warrantyMonths((short) 12)
                .minSafetyStock(5)
                .build();

        Part savedPart = partRepository.saveAndFlush(part);
        UUID partId = savedPart.getPartId();
        assertNotNull(partId);

        // Thực thi truy vấn khóa bi quan PESSIMISTIC_WRITE (SELECT ... FOR UPDATE)
        Optional<Part> lockedPartOpt = partRepository.findByIdForUpdate(partId);
        assertTrue(lockedPartOpt.isPresent(), "Phải truy vấn và khóa được bản ghi Part");
        Part lockedPart = lockedPartOpt.get();
        assertEquals(uniquePartNumber, lockedPart.getPartNumber());

        // Cập nhật thử giá vốn trong trạng thái khóa
        lockedPart.setUnitCost(new BigDecimal("120000.00"));
        partRepository.saveAndFlush(lockedPart);

        Part reloaded = partRepository.findById(partId).orElseThrow();
        assertEquals(new BigDecimal("120000.00"), reloaded.getUnitCost());
    }

    @Test
    @Transactional
    @DisplayName("Kiểm tra findByPartIdForUpdate trên PartInventoryRepository khóa bản ghi thành công")
    void testPartInventoryFindByPartIdForUpdate() {
        UUID testPartId = UUID.randomUUID();
        PartInventory inventory = PartInventory.builder()
                .partId(testPartId)
                .warehouseLocation("KHO-LOCK-01")
                .quantityOnHand(50)
                .quantityReserved(5)
                .build();

        PartInventory savedInventory = partInventoryRepository.saveAndFlush(inventory);
        assertNotNull(savedInventory.getInventoryId());

        // Thực thi truy vấn khóa bi quan PESSIMISTIC_WRITE (SELECT ... FOR UPDATE)
        Optional<PartInventory> lockedInvOpt = partInventoryRepository.findByPartIdForUpdate(testPartId);
        assertTrue(lockedInvOpt.isPresent(), "Phải truy vấn và khóa được bản ghi PartInventory theo partId");
        PartInventory lockedInv = lockedInvOpt.get();
        assertEquals(50, lockedInv.getQuantityOnHand());
        assertEquals("KHO-LOCK-01", lockedInv.getWarehouseLocation());

        // Cập nhật thử số lượng tồn kho trong trạng thái khóa
        lockedInv.setQuantityOnHand(70);
        lockedInv.setWarehouseLocation("KHO-LOCK-02");
        partInventoryRepository.saveAndFlush(lockedInv);

        PartInventory reloaded = partInventoryRepository.findByPartId(testPartId).orElseThrow();
        assertEquals(70, reloaded.getQuantityOnHand());
        assertEquals("KHO-LOCK-02", reloaded.getWarehouseLocation());
    }

    @Test
    @Transactional
    @DisplayName("Kiểm tra thứ tự khóa nhất quán: Khóa Part trước -> Khóa PartInventory sau (Ngăn ngừa Deadlock)")
    void testConsistentLockOrder() {
        String uniquePartNumber = "ORDER-LOCK-" + UUID.randomUUID().toString().substring(0, 8);
        Part part = Part.builder()
                .partNumber(uniquePartNumber)
                .partName("[Lock Order Test] Phụ tùng kiểm tra thứ tự khóa")
                .unit("Bộ")
                .unitCost(new BigDecimal("200000.00"))
                .retailPrice(new BigDecimal("300000.00"))
                .warrantyMonths((short) 24)
                .minSafetyStock(10)
                .build();

        Part savedPart = partRepository.saveAndFlush(part);
        UUID partId = savedPart.getPartId();

        PartInventory inventory = PartInventory.builder()
                .partId(partId)
                .warehouseLocation("KHO-ORDER-A")
                .quantityOnHand(25)
                .quantityReserved(0)
                .build();

        partInventoryRepository.saveAndFlush(inventory);

        // 1. Khóa Part trước
        Optional<Part> lockedPart = partRepository.findByIdForUpdate(partId);
        assertTrue(lockedPart.isPresent());

        // 2. Khóa PartInventory sau
        Optional<PartInventory> lockedInventory = partInventoryRepository.findByPartIdForUpdate(partId);
        assertTrue(lockedInventory.isPresent());

        // Xác nhận dữ liệu nhất quán
        assertEquals(uniquePartNumber, lockedPart.get().getPartNumber());
        assertEquals(25, lockedInventory.get().getQuantityOnHand());
    }

    @Test
    @Transactional
    @DisplayName("Kiểm tra findByIdForUpdate trả về Optional.empty khi partId không tồn tại")
    void testPartNotFoundForUpdate() {
        UUID nonExistentId = UUID.randomUUID();
        Optional<Part> result = partRepository.findByIdForUpdate(nonExistentId);
        assertTrue(result.isEmpty(), "Phải trả về empty khi không tìm thấy phụ tùng");
    }

    @Test
    @Transactional
    @DisplayName("Kiểm tra findByPartIdForUpdate trả về Optional.empty khi partId chưa có tồn kho")
    void testInventoryNotFoundForUpdate() {
        UUID nonExistentId = UUID.randomUUID();
        Optional<PartInventory> result = partInventoryRepository.findByPartIdForUpdate(nonExistentId);
        assertTrue(result.isEmpty(), "Phải trả về empty khi không tìm thấy bản ghi tồn kho");
    }

    @Test
    @Transactional
    @DisplayName("Kiểm tra lưu và truy vấn PartStockTransaction trên PostgreSQL thật")
    void testPartStockTransactionPersistenceAndQuery() {
        // Tạo Part hợp lệ để thỏa mãn ràng buộc khóa ngoại FK_part_stock_transactions_part
        String uniquePartNumber = "TX-PART-" + UUID.randomUUID().toString().substring(0, 8);
        Part part = Part.builder()
                .partNumber(uniquePartNumber)
                .partName("[TX Test] Phụ tùng kiểm thử Transaction")
                .unit("Cái")
                .unitCost(new BigDecimal("100000.00"))
                .retailPrice(new BigDecimal("150000.00"))
                .warrantyMonths((short) 12)
                .minSafetyStock(5)
                .build();
        Part savedPart = partRepository.saveAndFlush(part);
        UUID testPartId = savedPart.getPartId();
        String testRef = "REF-IT-" + UUID.randomUUID().toString().substring(0, 8);

        PartStockTransaction tx = PartStockTransaction.builder()
                .transactionType(PartStockTransaction.TYPE_INBOUND_MANUAL)
                .partId(testPartId)
                .referenceNumber(testRef)
                .quantityChanged(20)
                .unitCost(new BigDecimal("150000.00"))
                .balanceQuantity(50)
                .balanceUnitCost(new BigDecimal("140000.00"))
                .warehouseLocation("KHO-TEST-TX")
                .notes("Kiểm thử Transaction IT")
                .createdAt(LocalDateTime.now())
                .build();

        PartStockTransaction savedTx = partStockTransactionRepository.saveAndFlush(tx);
        assertNotNull(savedTx.getTransactionId(), "TransactionId phải được sinh tự động");

        // Kiểm tra existsByPartIdAndReferenceNumber (chống nhập trùng)
        assertTrue(partStockTransactionRepository.existsByPartIdAndReferenceNumber(testPartId, testRef));
        assertFalse(partStockTransactionRepository.existsByPartIdAndReferenceNumber(testPartId, "NON-EXISTENT-REF"));

        // Kiểm tra findByPartIdOrderByCreatedAtDesc
        List<PartStockTransaction> history = partStockTransactionRepository.findByPartIdOrderByCreatedAtDesc(testPartId);
        assertFalse(history.isEmpty());
        assertEquals(testRef, history.get(0).getReferenceNumber());
        assertEquals(20, history.get(0).getQuantityChanged());
    }
}
