package com.mekong.parts.service;

import com.mekong.parts.PartsServiceApplication;
import com.mekong.parts.dto.StockInboundRequestDTO;
import com.mekong.parts.dto.StockInboundResponseDTO;
import com.mekong.parts.entity.Part;
import com.mekong.parts.entity.PartInventory;
import com.mekong.parts.entity.PartStockTransaction;
import com.mekong.parts.repository.PartInventoryRepository;
import com.mekong.parts.repository.PartRepository;
import com.mekong.parts.repository.PartStockTransactionRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(classes = PartsServiceApplication.class)
@DisplayName("Integration Test: Nghiệp vụ Nhập kho Phụ tùng (Stock Inbound) trên PostgreSQL 17 Thật")
class StockInboundIT {

    @Autowired
    private StockInboundService stockInboundService;

    @Autowired
    private PartRepository partRepository;

    @Autowired
    private PartInventoryRepository partInventoryRepository;

    @Autowired
    private PartStockTransactionRepository partStockTransactionRepository;

    private Part createTestPart(String prefix, BigDecimal unitCost, BigDecimal retailPrice, int safetyStock) {
        String uniqueCode = prefix + "-" + UUID.randomUUID().toString().substring(0, 8);
        return partRepository.saveAndFlush(Part.builder()
                .partNumber(uniqueCode)
                .partName("[IT StockIn] " + uniqueCode)
                .unit("Cái")
                .unitCost(unitCost)
                .retailPrice(retailPrice)
                .warrantyMonths((short) 12)
                .minSafetyStock(safetyStock)
                .build());
    }

    private PartInventory createTestInventory(UUID partId, String location, int onHand, int reserved) {
        return partInventoryRepository.saveAndFlush(PartInventory.builder()
                .partId(partId)
                .warehouseLocation(location)
                .quantityOnHand(onHand)
                .quantityReserved(reserved)
                .build());
    }

    @Test
    @DisplayName("1. Nhập kho thành công: Tồn kho, giá vốn bình quân và bản ghi lịch sử cập nhật chính xác")
    void testStockInboundSuccess() {
        Part part = createTestPart("INB-OK", new BigDecimal("100000.00"), new BigDecimal("500000.00"), 5);
        PartInventory inventory = createTestInventory(part.getPartId(), "KHO-A-01", 10, 2);

        String refNo = "PO-SUCCESS-" + UUID.randomUUID().toString().substring(0, 8);
        UUID performedBy = UUID.randomUUID();

        StockInboundRequestDTO request = StockInboundRequestDTO.builder()
                .quantity(20)
                .unitCost(new BigDecimal("160000.00"))
                .warehouseLocation("KHO-A-02")
                .referenceNumber(refNo)
                .notes("Nhập kho thành công đợt 1")
                .performedBy(performedBy)
                .build();

        StockInboundResponseDTO response = stockInboundService.importStock(part.getPartId(), request);

        assertNotNull(response);
        assertNotNull(response.getTransactionId(), "Phải trả về ID giao dịch đã lưu");
        assertEquals(10, response.getPreviousQuantity());
        assertEquals(20, response.getAddedQuantity());
        assertEquals(30, response.getNewQuantityOnHand());
        assertEquals(28, response.getQuantityAvailable()); // 30 - 2 reserved
        assertEquals(new BigDecimal("140000.00"), response.getNewUnitCost()); // (10*100k + 20*160k)/30 = 140k
        assertEquals("KHO-A-02", response.getWarehouseLocation());

        // Kiểm tra database thật
        PartInventory updatedInv = partInventoryRepository.findByPartId(part.getPartId()).orElseThrow();
        assertEquals(30, updatedInv.getQuantityOnHand());
        assertEquals(28, updatedInv.getQuantityAvailable());
        assertEquals("KHO-A-02", updatedInv.getWarehouseLocation());

        Part updatedPart = partRepository.findById(part.getPartId()).orElseThrow();
        assertEquals(new BigDecimal("140000.00"), updatedPart.getUnitCost());

        List<PartStockTransaction> transactions = partStockTransactionRepository.findByPartIdOrderByCreatedAtDesc(part.getPartId());
        assertEquals(1, transactions.size());
        PartStockTransaction tx = transactions.get(0);
        assertEquals(response.getTransactionId(), tx.getTransactionId());
        assertEquals(refNo, tx.getReferenceNumber());
        assertEquals(20, tx.getQuantityChanged());
        assertEquals(new BigDecimal("160000.00"), tx.getUnitCost());
        assertEquals(30, tx.getBalanceQuantity());
        assertEquals(new BigDecimal("140000.00"), tx.getBalanceUnitCost());
        assertEquals(performedBy, tx.getPerformedBy());
    }

    @Test
    @DisplayName("2. Chống nhập trùng: Gửi lại cùng referenceNumber cho cùng phụ tùng bị từ chối và không tăng kho")
    void testDuplicateReferenceNumberRejected() {
        Part part = createTestPart("INB-DUP", new BigDecimal("100000.00"), new BigDecimal("500000.00"), 5);
        createTestInventory(part.getPartId(), "KHO-B-01", 10, 0);

        String refNo = "PO-DUP-" + UUID.randomUUID().toString().substring(0, 8);

        StockInboundRequestDTO req1 = StockInboundRequestDTO.builder()
                .quantity(5)
                .unitCost(new BigDecimal("100000.00"))
                .referenceNumber(refNo)
                .build();

        stockInboundService.importStock(part.getPartId(), req1);

        // Lần 2 với cùng referenceNumber
        StockInboundRequestDTO req2 = StockInboundRequestDTO.builder()
                .quantity(10)
                .unitCost(new BigDecimal("100000.00"))
                .referenceNumber(refNo)
                .build();

        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class, () ->
                stockInboundService.importStock(part.getPartId(), req2));

        assertTrue(ex.getMessage().contains("đã được sử dụng"));

        // Kiểm tra tồn kho không bị tăng lần hai
        PartInventory inv = partInventoryRepository.findByPartId(part.getPartId()).orElseThrow();
        assertEquals(15, inv.getQuantityOnHand(), "Tồn kho chỉ được tăng ở lần nhập đầu tiên");

        List<PartStockTransaction> txs = partStockTransactionRepository.findByPartIdOrderByCreatedAtDesc(part.getPartId());
        assertEquals(1, txs.size(), "Chỉ có duy nhất 1 bản ghi giao dịch được tạo");
    }

    @Test
    @DisplayName("3. Đa phụ tùng trên cùng chứng từ: Hai phụ tùng khác nhau cùng dùng chung referenceNumber được chấp nhận")
    void testMultiPartSameReferenceNumberAllowed() {
        Part partA = createTestPart("INB-MULTI-A", new BigDecimal("100000.00"), new BigDecimal("300000.00"), 5);
        createTestInventory(partA.getPartId(), "KHO-A", 10, 0);

        Part partB = createTestPart("INB-MULTI-B", new BigDecimal("200000.00"), new BigDecimal("400000.00"), 5);
        createTestInventory(partB.getPartId(), "KHO-B", 10, 0);

        String sharedPo = "PO-SHARED-" + UUID.randomUUID().toString().substring(0, 8);

        // Nhập partA với sharedPo
        StockInboundResponseDTO resA = stockInboundService.importStock(partA.getPartId(), StockInboundRequestDTO.builder()
                .quantity(5)
                .unitCost(new BigDecimal("100000.00"))
                .referenceNumber(sharedPo)
                .build());
        assertNotNull(resA);

        // Nhập partB với cùng sharedPo -> Phải thành công vì khác phụ tùng
        StockInboundResponseDTO resB = stockInboundService.importStock(partB.getPartId(), StockInboundRequestDTO.builder()
                .quantity(8)
                .unitCost(new BigDecimal("200000.00"))
                .referenceNumber(sharedPo)
                .build());
        assertNotNull(resB);

        assertEquals(15, partInventoryRepository.findByPartId(partA.getPartId()).orElseThrow().getQuantityOnHand());
        assertEquals(18, partInventoryRepository.findByPartId(partB.getPartId()).orElseThrow().getQuantityOnHand());
    }

    @Test
    @DisplayName("4. Rollback giao dịch: Lỗi vi phạm giá bán lẻ phải rollback 100%, không tăng kho và không lưu transaction")
    void testRollbackOnConstraintViolation() {
        Part part = createTestPart("INB-RB", new BigDecimal("100000.00"), new BigDecimal("150000.00"), 5);
        createTestInventory(part.getPartId(), "KHO-RB", 10, 0);

        String refNo = "PO-FAIL-" + UUID.randomUUID().toString().substring(0, 8);

        // Nhập với giá vốn cao khiến giá bình quân > retailPrice (150,000)
        StockInboundRequestDTO request = StockInboundRequestDTO.builder()
                .quantity(20)
                .unitCost(new BigDecimal("300000.00"))
                .referenceNumber(refNo)
                .build();

        assertThrows(IllegalArgumentException.class, () ->
                stockInboundService.importStock(part.getPartId(), request));

        // Kiểm tra rollback hoàn toàn
        Part reloadedPart = partRepository.findById(part.getPartId()).orElseThrow();
        assertEquals(new BigDecimal("100000.00"), reloadedPart.getUnitCost(), "Giá vốn không được thay đổi");

        PartInventory reloadedInv = partInventoryRepository.findByPartId(part.getPartId()).orElseThrow();
        assertEquals(10, reloadedInv.getQuantityOnHand(), "Số lượng tồn kho không được thay đổi");

        List<PartStockTransaction> txs = partStockTransactionRepository.findByPartIdOrderByCreatedAtDesc(part.getPartId());
        assertTrue(txs.isEmpty(), "Không được tạo bản ghi giao dịch nào khi xảy ra lỗi");
    }

    @Test
    @DisplayName("5. Nhập kho đồng thời (Concurrency): Nhiều threads nhập cùng lúc không làm sai lệch tồn kho nhờ Pessimistic Lock")
    void testConcurrentStockInboundNoLostUpdates() throws InterruptedException {
        Part part = createTestPart("INB-CONC", new BigDecimal("100000.00"), new BigDecimal("500000.00"), 5);
        createTestInventory(part.getPartId(), "KHO-CONC", 0, 0);

        int numberOfThreads = 5;
        int quantityPerThread = 10;
        ExecutorService executor = Executors.newFixedThreadPool(numberOfThreads);
        CountDownLatch startLatch = new CountDownLatch(1);
        CountDownLatch endLatch = new CountDownLatch(numberOfThreads);
        AtomicInteger successCount = new AtomicInteger(0);

        for (int i = 0; i < numberOfThreads; i++) {
            final int index = i;
            executor.submit(() -> {
                try {
                    startLatch.await(); // Chờ tất cả threads sẵn sàng để xuất phát cùng lúc
                    StockInboundRequestDTO req = StockInboundRequestDTO.builder()
                            .quantity(quantityPerThread)
                            .unitCost(new BigDecimal("120000.00"))
                            .referenceNumber("PO-CONC-" + index + "-" + UUID.randomUUID().toString().substring(0, 6))
                            .build();
                    stockInboundService.importStock(part.getPartId(), req);
                    successCount.incrementAndGet();
                } catch (Exception e) {
                    e.printStackTrace();
                } finally {
                    endLatch.countDown();
                }
            });
        }

        startLatch.countDown(); // Phát lệnh chạy đồng thời
        boolean completed = endLatch.await(15, TimeUnit.SECONDS);
        executor.shutdown();

        assertTrue(completed, "Toàn bộ các threads phải hoàn thành trong 15s");
        assertEquals(numberOfThreads, successCount.get(), "Cả 5 threads phải nhập thành công");

        // Kiểm tra tồn kho cuối cùng: 0 + 5 * 10 = 50
        PartInventory inv = partInventoryRepository.findByPartId(part.getPartId()).orElseThrow();
        assertEquals(50, inv.getQuantityOnHand(), "Tồn kho phải chính xác 50, không bị lost update");

        List<PartStockTransaction> txs = partStockTransactionRepository.findByPartIdOrderByCreatedAtDesc(part.getPartId());
        assertEquals(5, txs.size(), "Phải ghi nhận đúng 5 bản ghi giao dịch");
    }

    @Test
    @DisplayName("6. Preview không thay đổi database: Tính thử không cập nhật tồn kho hay tạo giao dịch")
    void testPreviewStockInboundDoesNotMutateDatabase() {
        Part part = createTestPart("INB-PREV", new BigDecimal("100000.00"), new BigDecimal("500000.00"), 5);
        createTestInventory(part.getPartId(), "KHO-PREV-01", 10, 0);

        StockInboundRequestDTO request = StockInboundRequestDTO.builder()
                .quantity(20)
                .unitCost(new BigDecimal("160000.00"))
                .warehouseLocation("KHO-PREV-NEW")
                .referenceNumber("PO-PREV-001")
                .build();

        StockInboundResponseDTO preview = stockInboundService.previewStockInbound(part.getPartId(), request);

        assertNotNull(preview);
        assertNull(preview.getTransactionId(), "Preview không được có transactionId");
        assertEquals(30, preview.getNewQuantityOnHand());
        assertEquals(new BigDecimal("140000.00"), preview.getNewUnitCost());

        // Kiểm tra database: hoàn toàn không thay đổi
        PartInventory inv = partInventoryRepository.findByPartId(part.getPartId()).orElseThrow();
        assertEquals(10, inv.getQuantityOnHand(), "Tồn kho trong DB không được thay đổi sau preview");
        assertEquals("KHO-PREV-01", inv.getWarehouseLocation(), "Vị trí kho không được thay đổi");

        Part dbPart = partRepository.findById(part.getPartId()).orElseThrow();
        assertEquals(new BigDecimal("100000.00"), dbPart.getUnitCost(), "Giá vốn trong DB không được thay đổi");

        List<PartStockTransaction> txs = partStockTransactionRepository.findByPartIdOrderByCreatedAtDesc(part.getPartId());
        assertTrue(txs.isEmpty(), "Tuyệt đối không được tạo bản ghi giao dịch nào khi preview");
    }
}
