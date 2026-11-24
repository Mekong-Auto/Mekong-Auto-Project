package com.mekong.parts.service;

import com.mekong.parts.PartsServiceApplication;
import com.mekong.parts.common.exception.PartCounterSaleConflictException;
import com.mekong.parts.dto.StockInboundRequestDTO;
import com.mekong.parts.dto.countersale.CounterSaleItemRequestDTO;
import com.mekong.parts.dto.countersale.CounterSaleResponseDTO;
import com.mekong.parts.dto.countersale.CreateCounterSaleRequestDTO;
import com.mekong.parts.entity.Part;
import com.mekong.parts.entity.PartInventory;
import com.mekong.parts.entity.PartStockTransaction;
import com.mekong.parts.repository.PartInventoryRepository;
import com.mekong.parts.repository.PartRepository;
import com.mekong.parts.repository.PartStockTransactionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(classes = PartsServiceApplication.class)
@DisplayName("Concurrency Integration Test: Bán phụ tùng tại quầy cạnh tranh & chống Deadlock trên PostgreSQL 17")
class PartCounterSaleConcurrencyIT {

    @Autowired
    private PartCounterSaleService counterSaleService;

    @Autowired
    private StockInboundService stockInboundService;

    @Autowired
    private PartRepository partRepository;

    @Autowired
    private PartInventoryRepository partInventoryRepository;

    @Autowired
    private PartStockTransactionRepository partStockTransactionRepository;

    private Part part1;
    private Part part2;
    private final UUID staffId = UUID.fromString("11111111-2222-3333-4444-555555555555");

    @BeforeEach
    void setUp() {
        String suffix = UUID.randomUUID().toString().substring(0, 8);

        part1 = partRepository.save(Part.builder()
                .partNumber("CONC-1-" + suffix)
                .partName("Lọc xăng Camry Concurrency")
                .unit("Cái")
                .unitCost(new BigDecimal("180000.00"))
                .retailPrice(new BigDecimal("280000.00"))
                .minSafetyStock(5)
                .build());

        part2 = partRepository.save(Part.builder()
                .partNumber("CONC-2-" + suffix)
                .partName("Curoa tổng Innova Concurrency")
                .unit("Sợi")
                .unitCost(new BigDecimal("300000.00"))
                .retailPrice(new BigDecimal("450000.00"))
                .minSafetyStock(5)
                .build());
    }

    @Test
    @DisplayName("1. Cạnh tranh mua cùng một phụ tùng: Không bao giờ âm tồn kho hoặc bán vượt tồn khả dụng")
    void testConcurrentSales_SamePart_NoOverSelling() throws InterruptedException {
        // Tồn on_hand = 10, reserved = 2 => available = 8.
        partInventoryRepository.save(PartInventory.builder()
                .partId(part1.getPartId())
                .warehouseLocation("MAIN_WAREHOUSE")
                .quantityOnHand(10)
                .quantityReserved(2)
                .build());

        int threadCount = 8;
        int buyQtyPerThread = 2; // Tổng nhu cầu: 8 * 2 = 16, trong khi khả dụng chỉ có 8 (chỉ đủ cho 4 luồng)

        ExecutorService executor = Executors.newFixedThreadPool(threadCount);
        CountDownLatch readyLatch = new CountDownLatch(threadCount);
        CountDownLatch startLatch = new CountDownLatch(1);
        CountDownLatch doneLatch = new CountDownLatch(threadCount);

        AtomicInteger successCount = new AtomicInteger(0);
        AtomicInteger conflictCount = new AtomicInteger(0);

        for (int i = 0; i < threadCount; i++) {
            executor.submit(() -> {
                readyLatch.countDown();
                try {
                    startLatch.await();
                    CreateCounterSaleRequestDTO req = CreateCounterSaleRequestDTO.builder()
                            .warehouseStaffId(staffId)
                            .items(List.of(new CounterSaleItemRequestDTO(part1.getPartId(), buyQtyPerThread)))
                            .build();

                    counterSaleService.createSale(req);
                    successCount.incrementAndGet();
                } catch (PartCounterSaleConflictException e) {
                    conflictCount.incrementAndGet();
                } catch (Exception e) {
                    e.printStackTrace();
                } finally {
                    doneLatch.countDown();
                }
            });
        }

        readyLatch.await(5, TimeUnit.SECONDS);
        startLatch.countDown();
        assertTrue(doneLatch.await(15, TimeUnit.SECONDS));
        executor.shutdown();

        // Đúng 4 luồng thành công (4 * 2 = 8 phụ tùng đã bán)
        assertEquals(4, successCount.get());
        assertEquals(4, conflictCount.get());

        // Kiểm tra tồn kho cuối cùng
        PartInventory finalInv = partInventoryRepository.findByPartId(part1.getPartId()).orElseThrow();
        assertEquals(2, finalInv.getQuantityOnHand()); // 10 - 8 = 2
        assertEquals(2, finalInv.getQuantityReserved()); // Vẫn nguyên 2
        assertEquals(0, finalInv.getQuantityAvailable()); // Hết sạch tồn khả dụng, không bị âm!
    }

    @Test
    @DisplayName("2. Khóa đa phụ tùng theo thứ tự ngược nhau: Triệt tiêu hoàn toàn Deadlock nhờ sắp xếp partId ASC")
    void testConcurrentSales_OppositeOrder_NoDeadlock() throws InterruptedException {
        partInventoryRepository.save(PartInventory.builder()
                .partId(part1.getPartId())
                .warehouseLocation("MAIN_WAREHOUSE")
                .quantityOnHand(50)
                .quantityReserved(0)
                .build());

        partInventoryRepository.save(PartInventory.builder()
                .partId(part2.getPartId())
                .warehouseLocation("MAIN_WAREHOUSE")
                .quantityOnHand(50)
                .quantityReserved(0)
                .build());

        int iterations = 10;
        ExecutorService executor = Executors.newFixedThreadPool(2);
        CountDownLatch doneLatch = new CountDownLatch(iterations * 2);
        AtomicInteger successCount = new AtomicInteger(0);
        AtomicInteger errorCount = new AtomicInteger(0);

        for (int i = 0; i < iterations; i++) {
            // Thread A gửi [part1, part2]
            executor.submit(() -> {
                try {
                    CreateCounterSaleRequestDTO req = CreateCounterSaleRequestDTO.builder()
                            .warehouseStaffId(staffId)
                            .items(List.of(
                                    new CounterSaleItemRequestDTO(part1.getPartId(), 1),
                                    new CounterSaleItemRequestDTO(part2.getPartId(), 1)
                            ))
                            .build();
                    counterSaleService.createSale(req);
                    successCount.incrementAndGet();
                } catch (Exception e) {
                    errorCount.incrementAndGet();
                } finally {
                    doneLatch.countDown();
                }
            });

            // Thread B gửi ngược lại [part2, part1]
            executor.submit(() -> {
                try {
                    CreateCounterSaleRequestDTO req = CreateCounterSaleRequestDTO.builder()
                            .warehouseStaffId(staffId)
                            .items(List.of(
                                    new CounterSaleItemRequestDTO(part2.getPartId(), 1),
                                    new CounterSaleItemRequestDTO(part1.getPartId(), 1)
                            ))
                            .build();
                    counterSaleService.createSale(req);
                    successCount.incrementAndGet();
                } catch (Exception e) {
                    errorCount.incrementAndGet();
                } finally {
                    doneLatch.countDown();
                }
            });
        }

        assertTrue(doneLatch.await(20, TimeUnit.SECONDS));
        executor.shutdown();

        assertEquals(iterations * 2, successCount.get());
        assertEquals(0, errorCount.get());

        // Kiểm tra tồn kho sau 20 giao dịch: mỗi loại bán 20 cái
        PartInventory finalInv1 = partInventoryRepository.findByPartId(part1.getPartId()).orElseThrow();
        PartInventory finalInv2 = partInventoryRepository.findByPartId(part2.getPartId()).orElseThrow();
        assertEquals(30, finalInv1.getQuantityOnHand()); // 50 - 20 = 30
        assertEquals(30, finalInv2.getQuantityOnHand()); // 50 - 20 = 30
    }

    @Test
    @DisplayName("3. Cạnh tranh cùng requestId đồng thời: Chỉ trừ kho đúng 1 lần duy nhất")
    void testConcurrentSales_SameRequestId_AtomicDeductionOnce() throws InterruptedException {
        partInventoryRepository.save(PartInventory.builder()
                .partId(part1.getPartId())
                .warehouseLocation("MAIN_WAREHOUSE")
                .quantityOnHand(20)
                .quantityReserved(0)
                .build());

        String concurrentReqId = "RACE-REQ-" + UUID.randomUUID();
        int threads = 4;
        ExecutorService executor = Executors.newFixedThreadPool(threads);
        CountDownLatch startLatch = new CountDownLatch(1);
        CountDownLatch doneLatch = new CountDownLatch(threads);

        List<CounterSaleResponseDTO> responses = Collections.synchronizedList(new ArrayList<>());

        for (int i = 0; i < threads; i++) {
            executor.submit(() -> {
                try {
                    startLatch.await();
                    CreateCounterSaleRequestDTO req = CreateCounterSaleRequestDTO.builder()
                            .requestId(concurrentReqId)
                            .warehouseStaffId(staffId)
                            .items(List.of(new CounterSaleItemRequestDTO(part1.getPartId(), 3)))
                            .build();

                    CounterSaleResponseDTO res = counterSaleService.createSale(req);
                    responses.add(res);
                } catch (Exception e) {
                    e.printStackTrace();
                } finally {
                    doneLatch.countDown();
                }
            });
        }

        startLatch.countDown();
        assertTrue(doneLatch.await(10, TimeUnit.SECONDS));
        executor.shutdown();

        // Tất cả các luồng đều nhận kết quả thành công và cùng chung saleId
        assertEquals(threads, responses.size());
        UUID commonSaleId = responses.get(0).getSaleId();
        for (CounterSaleResponseDTO res : responses) {
            assertEquals(commonSaleId, res.getSaleId());
        }

        // Tồn kho CHỈ trừ 3 cái (từ 20 xuống 17), KHÔNG trừ 12 cái!
        PartInventory finalInv = partInventoryRepository.findByPartId(part1.getPartId()).orElseThrow();
        assertEquals(17, finalInv.getQuantityOnHand());
    }

    @Test
    @DisplayName("4. POS cạnh tranh với Stock Inbound: Đồng thời bán và nhập kho không gây Lost Update")
    void testConcurrentSales_CompetingWithStockInbound() throws InterruptedException {
        partInventoryRepository.save(PartInventory.builder()
                .partId(part1.getPartId())
                .warehouseLocation("MAIN_WAREHOUSE")
                .quantityOnHand(10)
                .quantityReserved(0)
                .build());

        ExecutorService executor = Executors.newFixedThreadPool(2);
        CountDownLatch startLatch = new CountDownLatch(1);
        CountDownLatch doneLatch = new CountDownLatch(2);

        // Luồng 1: Bán 4 cái
        executor.submit(() -> {
            try {
                startLatch.await();
                CreateCounterSaleRequestDTO saleReq = CreateCounterSaleRequestDTO.builder()
                        .warehouseStaffId(staffId)
                        .items(List.of(new CounterSaleItemRequestDTO(part1.getPartId(), 4)))
                        .build();
                counterSaleService.createSale(saleReq);
            } catch (Exception e) {
                e.printStackTrace();
            } finally {
                doneLatch.countDown();
            }
        });

        // Luồng 2: Nhập kho thêm 10 cái
        executor.submit(() -> {
            try {
                startLatch.await();
                StockInboundRequestDTO inboundReq = StockInboundRequestDTO.builder()
                        .quantity(10)
                        .unitCost(new BigDecimal("180000.00"))
                        .warehouseLocation("MAIN_WAREHOUSE")
                        .referenceNumber("INB-CONC-" + UUID.randomUUID())
                        .performedBy(staffId)
                        .build();
                stockInboundService.importStock(part1.getPartId(), inboundReq);
            } catch (Exception e) {
                e.printStackTrace();
            } finally {
                doneLatch.countDown();
            }
        });

        startLatch.countDown();
        assertTrue(doneLatch.await(10, TimeUnit.SECONDS));
        executor.shutdown();

        // Ban đầu 10, bán 4 (-4), nhập 10 (+10) => Kết quả phải chính xác 16
        PartInventory finalInv = partInventoryRepository.findByPartId(part1.getPartId()).orElseThrow();
        assertEquals(16, finalInv.getQuantityOnHand());
    }
}
