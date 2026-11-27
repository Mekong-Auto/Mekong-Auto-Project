package com.mekong.parts.service;

import com.mekong.parts.PartsServiceApplication;
import com.mekong.parts.common.exception.PartCounterSaleConflictException;
import com.mekong.parts.common.exception.PartReservationConflictException;
import com.mekong.parts.dto.outbound.PartOutboundIssueItemRequestDTO;
import com.mekong.parts.dto.outbound.PartOutboundIssueRequestDTO;
import com.mekong.parts.dto.PartPurchaseOrderStatus;
import com.mekong.parts.dto.PartReservationItemRequestDTO;
import com.mekong.parts.dto.PartReservationReleaseRequestDTO;
import com.mekong.parts.dto.PartReservationRequestDTO;
import com.mekong.parts.dto.StockInboundRequestDTO;
import com.mekong.parts.dto.backorder.PartBackorderReceiveItemRequestDTO;
import com.mekong.parts.dto.backorder.PartBackorderReceiveRequestDTO;
import com.mekong.parts.dto.countersale.CounterSaleItemRequestDTO;
import com.mekong.parts.dto.countersale.CounterSaleResponseDTO;
import com.mekong.parts.dto.countersale.CreateCounterSaleRequestDTO;
import com.mekong.parts.entity.Part;
import com.mekong.parts.entity.PartCounterSale;
import com.mekong.parts.entity.PartInventory;
import com.mekong.parts.entity.PartPOItem;
import com.mekong.parts.entity.PartPurchaseOrder;
import com.mekong.parts.entity.PartStockTransaction;
import com.mekong.parts.repository.PartCounterSaleRepository;
import com.mekong.parts.repository.PartInventoryRepository;
import com.mekong.parts.repository.PartPOItemRepository;
import com.mekong.parts.repository.PartPurchaseOrderRepository;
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
import java.util.concurrent.atomic.AtomicBoolean;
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
    private JobCardOutboundService jobCardOutboundService;

    @Autowired
    private PartBackorderService backorderService;

    @Autowired
    private PartRepository partRepository;

    @Autowired
    private PartInventoryRepository partInventoryRepository;

    @Autowired
    private PartStockTransactionRepository partStockTransactionRepository;

    @Autowired
    private PartPurchaseOrderRepository purchaseOrderRepository;

    @Autowired
    private PartPOItemRepository poItemRepository;

    @Autowired
    private PartCounterSaleRepository partCounterSaleRepository;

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

    @Test
    @DisplayName("5. POS cạnh tranh với Workshop Reserve: Tổng nhu cầu vượt tồn khả dụng -> đúng 1 bên thành công, không âm tồn")
    void testConcurrentSales_CompetingWithWorkshopReserve() throws InterruptedException {
        // Tồn on_hand = 10, reserved = 0 => available = 10.
        partInventoryRepository.save(PartInventory.builder()
                .partId(part1.getPartId())
                .warehouseLocation("MAIN_WAREHOUSE")
                .quantityOnHand(10)
                .quantityReserved(0)
                .build());

        ExecutorService executor = Executors.newFixedThreadPool(2);
        CountDownLatch startLatch = new CountDownLatch(1);
        CountDownLatch doneLatch = new CountDownLatch(2);

        AtomicBoolean posSuccess = new AtomicBoolean(false);
        AtomicBoolean reserveSuccess = new AtomicBoolean(false);

        // Luồng 1: POS mua 6 cái
        executor.submit(() -> {
            try {
                startLatch.await();
                CreateCounterSaleRequestDTO saleReq = CreateCounterSaleRequestDTO.builder()
                        .warehouseStaffId(staffId)
                        .items(List.of(new CounterSaleItemRequestDTO(part1.getPartId(), 6)))
                        .build();
                counterSaleService.createSale(saleReq);
                posSuccess.set(true);
            } catch (PartCounterSaleConflictException ignored) {
            } catch (Exception e) {
                e.printStackTrace();
            } finally {
                doneLatch.countDown();
            }
        });

        // Luồng 2: Workshop giữ chỗ 6 cái cho Job Card
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        executor.submit(() -> {
            try {
                startLatch.await();
                PartReservationRequestDTO resReq = PartReservationRequestDTO.builder()
                        .quotationId(quotationId)
                        .quotationVersion(1)
                        .items(List.of(new PartReservationItemRequestDTO(part1.getPartNumber(), 6)))
                        .build();
                jobCardOutboundService.reserveJobCardParts(jobCardId, resReq);
                reserveSuccess.set(true);
            } catch (PartReservationConflictException ignored) {
            } catch (Exception e) {
                e.printStackTrace();
            } finally {
                doneLatch.countDown();
            }
        });

        startLatch.countDown();
        assertTrue(doneLatch.await(10, TimeUnit.SECONDS));
        executor.shutdown();

        // Đúng 1 bên thành công vì tổng nhu cầu 12 > 10 khả dụng
        assertTrue(posSuccess.get() ^ reserveSuccess.get(), "Chỉ đúng 1 trong 2 thao tác được phép thành công");

        PartInventory inv = partInventoryRepository.findByPartId(part1.getPartId()).orElseThrow();
        if (posSuccess.get()) {
            assertEquals(4, inv.getQuantityOnHand());
            assertEquals(0, inv.getQuantityReserved());
        } else {
            assertEquals(10, inv.getQuantityOnHand());
            assertEquals(6, inv.getQuantityReserved());
        }
        assertTrue(inv.getQuantityOnHand() >= inv.getQuantityReserved());
        assertTrue(inv.getQuantityAvailable() >= 0);
    }

    @Test
    @DisplayName("6. POS cạnh tranh với Workshop Release: Giải phóng giữ chỗ và bán tại quầy không gây sai lệch tồn kho")
    void testConcurrentSales_CompetingWithWorkshopRelease() throws InterruptedException {
        // Tồn on_hand = 10, ban đầu reserved = 0.
        partInventoryRepository.save(PartInventory.builder()
                .partId(part1.getPartId())
                .warehouseLocation("MAIN_WAREHOUSE")
                .quantityOnHand(10)
                .quantityReserved(0)
                .build());

        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        // Tạo trước reservation 6 cái => on_hand = 10, reserved = 6, available = 4
        jobCardOutboundService.reserveJobCardParts(jobCardId, PartReservationRequestDTO.builder()
                .quotationId(quotationId)
                .quotationVersion(1)
                .items(List.of(new PartReservationItemRequestDTO(part1.getPartNumber(), 6)))
                .build());

        ExecutorService executor = Executors.newFixedThreadPool(2);
        CountDownLatch startLatch = new CountDownLatch(1);
        CountDownLatch doneLatch = new CountDownLatch(2);

        // Luồng 1: POS mua 3 cái
        executor.submit(() -> {
            try {
                startLatch.await();
                CreateCounterSaleRequestDTO saleReq = CreateCounterSaleRequestDTO.builder()
                        .warehouseStaffId(staffId)
                        .items(List.of(new CounterSaleItemRequestDTO(part1.getPartId(), 3)))
                        .build();
                counterSaleService.createSale(saleReq);
            } catch (Exception e) {
                e.printStackTrace();
            } finally {
                doneLatch.countDown();
            }
        });

        // Luồng 2: Workshop giải phóng 6 cái đã giữ chỗ
        executor.submit(() -> {
            try {
                startLatch.await();
                PartReservationReleaseRequestDTO releaseReq = PartReservationReleaseRequestDTO.builder()
                        .quotationId(quotationId)
                        .quotationVersion(1)
                        .reason("Khách hủy báo giá")
                        .build();
                jobCardOutboundService.releaseJobCardParts(jobCardId, releaseReq);
            } catch (Exception e) {
                e.printStackTrace();
            } finally {
                doneLatch.countDown();
            }
        });

        startLatch.countDown();
        assertTrue(doneLatch.await(10, TimeUnit.SECONDS));
        executor.shutdown();

        PartInventory inv = partInventoryRepository.findByPartId(part1.getPartId()).orElseThrow();
        // Bán 3 (-3 on_hand) => on_hand = 7. Release 6 (-6 reserved) => reserved = 0. available = 7.
        assertEquals(7, inv.getQuantityOnHand());
        assertEquals(0, inv.getQuantityReserved());
        assertEquals(7, inv.getQuantityAvailable());
    }

    @Test
    @DisplayName("7. POS cạnh tranh với Workshop Issue: Xuất kho xưởng và bán lẻ quầy đồng thời không xung đột")
    void testConcurrentSales_CompetingWithWorkshopIssue() throws InterruptedException {
        // Tồn on_hand = 15, ban đầu reserved = 0.
        partInventoryRepository.save(PartInventory.builder()
                .partId(part1.getPartId())
                .warehouseLocation("MAIN_WAREHOUSE")
                .quantityOnHand(15)
                .quantityReserved(0)
                .build());

        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        // Giữ chỗ 6 cái => on_hand = 15, reserved = 6, available = 9
        jobCardOutboundService.reserveJobCardParts(jobCardId, PartReservationRequestDTO.builder()
                .quotationId(quotationId)
                .quotationVersion(1)
                .items(List.of(new PartReservationItemRequestDTO(part1.getPartNumber(), 6)))
                .build());

        ExecutorService executor = Executors.newFixedThreadPool(2);
        CountDownLatch startLatch = new CountDownLatch(1);
        CountDownLatch doneLatch = new CountDownLatch(2);

        // Luồng 1: POS mua 4 cái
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

        // Luồng 2: Workshop xuất kho 4 cái theo phiếu giữ chỗ
        executor.submit(() -> {
            try {
                startLatch.await();
                PartOutboundIssueRequestDTO issueReq = PartOutboundIssueRequestDTO.builder()
                        .quotationId(quotationId)
                        .quotationVersion(1)
                        .requestId(UUID.randomUUID())
                        .performedBy(staffId)
                        .items(List.of(PartOutboundIssueItemRequestDTO.builder()
                                .partNumber(part1.getPartNumber())
                                .quantity(4)
                                .build()))
                        .build();
                jobCardOutboundService.issueJobCardParts(jobCardId, issueReq);
            } catch (Exception e) {
                e.printStackTrace();
            } finally {
                doneLatch.countDown();
            }
        });

        startLatch.countDown();
        assertTrue(doneLatch.await(10, TimeUnit.SECONDS));
        executor.shutdown();

        // Ban đầu on_hand=15, POS bán 4 (-4), Workshop xuất 4 (-4) => on_hand = 7.
        // Reserved ban đầu 6, Workshop xuất 4 (-4) => reserved = 2.
        // Available = 7 - 2 = 5.
        PartInventory inv = partInventoryRepository.findByPartId(part1.getPartId()).orElseThrow();
        assertEquals(7, inv.getQuantityOnHand());
        assertEquals(2, inv.getQuantityReserved());
        assertEquals(5, inv.getQuantityAvailable());
    }

    @Test
    @DisplayName("8. POS cạnh tranh với Backorder Receive: Nhận hàng bù từ NCC và bán tại quầy đồng thời")
    void testConcurrentSales_CompetingWithBackorderReceive() throws InterruptedException {
        // Tồn on_hand = 0, reserved = 0 => available = 0.
        partInventoryRepository.save(PartInventory.builder()
                .partId(part1.getPartId())
                .warehouseLocation("MAIN_WAREHOUSE")
                .quantityOnHand(0)
                .quantityReserved(0)
                .build());

        // Chuẩn bị đơn PO Backorder ở trạng thái ORDERED_FACTORY
        PartPurchaseOrder po = purchaseOrderRepository.save(PartPurchaseOrder.builder()
                .poNumber("BO-CONC-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase())
                .createdBy(staffId)
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .build());

        PartPOItem poItem = poItemRepository.save(PartPOItem.builder()
                .purchaseOrder(po)
                .partId(part1.getPartId())
                .quantityOrdered(10)
                .quantityReceived(0)
                .targetJobCardId(UUID.randomUUID())
                .build());
        po.addItem(poItem);

        ExecutorService executor = Executors.newFixedThreadPool(2);
        CountDownLatch startLatch = new CountDownLatch(1);
        CountDownLatch doneLatch = new CountDownLatch(2);

        AtomicBoolean posSuccess = new AtomicBoolean(false);

        // Luồng 1: POS muốn mua 3 cái
        executor.submit(() -> {
            try {
                startLatch.await();
                CreateCounterSaleRequestDTO saleReq = CreateCounterSaleRequestDTO.builder()
                        .warehouseStaffId(staffId)
                        .items(List.of(new CounterSaleItemRequestDTO(part1.getPartId(), 3)))
                        .build();
                counterSaleService.createSale(saleReq);
                posSuccess.set(true);
            } catch (PartCounterSaleConflictException ignored) {
            } catch (Exception e) {
                e.printStackTrace();
            } finally {
                doneLatch.countDown();
            }
        });

        // Luồng 2: Nhận 10 cái từ Backorder về kho
        executor.submit(() -> {
            try {
                startLatch.await();
                PartBackorderReceiveRequestDTO rcvReq = PartBackorderReceiveRequestDTO.builder()
                        .requestId(UUID.randomUUID())
                        .performedBy(staffId)
                        .referenceNumber("GRN-CONC-" + UUID.randomUUID().toString().substring(0, 6))
                        .items(List.of(PartBackorderReceiveItemRequestDTO.builder()
                                .poItemId(poItem.getPoItemId())
                                .partId(part1.getPartId())
                                .quantity(10)
                                .unitCost(new BigDecimal("180000.00"))
                                .build()))
                        .build();
                backorderService.receiveBackorder(po.getPoId(), rcvReq);
            } catch (Exception e) {
                e.printStackTrace();
            } finally {
                doneLatch.countDown();
            }
        });

        startLatch.countDown();
        assertTrue(doneLatch.await(10, TimeUnit.SECONDS));
        executor.shutdown();

        PartInventory inv = partInventoryRepository.findByPartId(part1.getPartId()).orElseThrow();
        if (posSuccess.get()) {
            // Nhập 10, bán 3 => on_hand = 7
            assertEquals(7, inv.getQuantityOnHand());
        } else {
            // POS chạy trước khi nhập xong nên bị từ chối; sau đó nhập 10 => on_hand = 10
            assertEquals(10, inv.getQuantityOnHand());
        }
        assertTrue(inv.getQuantityOnHand() >= 0);
    }

    @Test
    @DisplayName("9. Cạnh tranh cùng requestId nhưng khác payload đồng thời: 1 bên thành công, 1 bên nhận 409 Conflict")
    void testConcurrentSales_SameRequestId_DifferentPayload_OneSucceedsOneConflict() throws InterruptedException {
        partInventoryRepository.save(PartInventory.builder()
                .partId(part1.getPartId())
                .warehouseLocation("MAIN_WAREHOUSE")
                .quantityOnHand(20)
                .quantityReserved(0)
                .build());

        String sharedRequestId = "REQ-CONC-CONFLICT-" + UUID.randomUUID();

        // Payload 1: mua part1 qty=2
        CreateCounterSaleRequestDTO req1 = CreateCounterSaleRequestDTO.builder()
                .requestId(sharedRequestId)
                .warehouseStaffId(staffId)
                .items(List.of(new CounterSaleItemRequestDTO(part1.getPartId(), 2)))
                .build();

        // Payload 2: mua part1 qty=4
        CreateCounterSaleRequestDTO req2 = CreateCounterSaleRequestDTO.builder()
                .requestId(sharedRequestId)
                .warehouseStaffId(staffId)
                .items(List.of(new CounterSaleItemRequestDTO(part1.getPartId(), 4)))
                .build();

        ExecutorService executor = Executors.newFixedThreadPool(2);
        CountDownLatch startLatch = new CountDownLatch(1);
        CountDownLatch doneLatch = new CountDownLatch(2);

        AtomicInteger successCount = new AtomicInteger(0);
        AtomicInteger conflictCount = new AtomicInteger(0);

        executor.submit(() -> {
            try {
                startLatch.await();
                counterSaleService.createSale(req1);
                successCount.incrementAndGet();
            } catch (PartCounterSaleConflictException e) {
                conflictCount.incrementAndGet();
            } catch (Exception e) {
                e.printStackTrace();
            } finally {
                doneLatch.countDown();
            }
        });

        executor.submit(() -> {
            try {
                startLatch.await();
                counterSaleService.createSale(req2);
                successCount.incrementAndGet();
            } catch (PartCounterSaleConflictException e) {
                conflictCount.incrementAndGet();
            } catch (Exception e) {
                e.printStackTrace();
            } finally {
                doneLatch.countDown();
            }
        });

        startLatch.countDown();
        assertTrue(doneLatch.await(10, TimeUnit.SECONDS));
        executor.shutdown();

        assertEquals(1, successCount.get(), "Đúng 1 giao dịch thành công");
        assertEquals(1, conflictCount.get(), "Giao dịch xung đột cùng requestId nhận HTTP 409 Conflict");

        // Database chỉ có đúng 1 bản ghi với sharedRequestId
        PartCounterSale persisted = partCounterSaleRepository.findByRequestId(sharedRequestId).orElseThrow();
        assertNotNull(persisted.getSaleId());

        // Tồn kho bị trừ tương ứng với payload thành công (hoặc -2 hoặc -4, không bị trừ cả hai = -6)
        PartInventory inv = partInventoryRepository.findByPartId(part1.getPartId()).orElseThrow();
        assertTrue(inv.getQuantityOnHand() == 18 || inv.getQuantityOnHand() == 16);
    }
}
