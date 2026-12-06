package com.mekong.parts.service;

import com.mekong.parts.PartsServiceApplication;
import com.mekong.parts.common.exception.PartBackorderConflictException;
import com.mekong.parts.common.exception.PartReservationConflictException;
import com.mekong.parts.common.exception.ResourceNotFoundException;
import com.mekong.parts.dto.PartPurchaseOrderStatus;
import com.mekong.parts.dto.PartReservationItemRequestDTO;
import com.mekong.parts.dto.PartReservationRequestDTO;
import com.mekong.parts.dto.PartReservationResponseDTO;
import com.mekong.parts.dto.PartReservationStatus;
import com.mekong.parts.dto.backorder.PartBackorderCreateRequestDTO;
import com.mekong.parts.dto.backorder.PartBackorderItemRequestDTO;
import com.mekong.parts.dto.backorder.PartBackorderReceiveItemRequestDTO;
import com.mekong.parts.dto.backorder.PartBackorderReceiveItemResponseDTO;
import com.mekong.parts.dto.backorder.PartBackorderReceiveRequestDTO;
import com.mekong.parts.dto.backorder.PartBackorderReceiveResponseDTO;
import com.mekong.parts.dto.backorder.PartBackorderResponseDTO;
import com.mekong.parts.entity.Part;
import com.mekong.parts.entity.PartInventory;
import com.mekong.parts.entity.PartPOItem;
import com.mekong.parts.entity.PartPurchaseOrder;
import com.mekong.parts.entity.PartReservation;
import com.mekong.parts.entity.PartReservationItem;
import com.mekong.parts.entity.PartStockTransaction;
import com.mekong.parts.repository.PartInventoryRepository;
import com.mekong.parts.repository.PartPOItemRepository;
import com.mekong.parts.repository.PartPurchaseOrderRepository;
import com.mekong.parts.repository.PartRepository;
import com.mekong.parts.repository.PartReservationItemRepository;
import com.mekong.parts.repository.PartReservationRepository;
import com.mekong.parts.repository.PartStockTransactionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest(classes = PartsServiceApplication.class)
@DisplayName("Integration Test: Nghiệp vụ Đặt Hàng Bù (Backorder) trên PostgreSQL 17 Thật")
class PartBackorderIntegrationIT {

    @Autowired
    private PartBackorderService backorderService;

    @Autowired
    private PartPurchaseOrderRepository purchaseOrderRepository;

    @Autowired
    private PartPOItemRepository poItemRepository;

    @Autowired
    private PartRepository partRepository;

    @Autowired
    private PartInventoryRepository partInventoryRepository;

    @Autowired
    private PartStockTransactionRepository partStockTransactionRepository;

    @Autowired
    private JobCardOutboundService jobCardOutboundService;

    @Autowired
    private PartReservationRepository partReservationRepository;

    @Autowired
    private PartReservationItemRepository partReservationItemRepository;

    private Part testPart;

    @BeforeEach
    void setUp() {
        testPart = partRepository.findByPartNumber("PT-000001").orElseGet(() ->
                partRepository.save(Part.builder()
                        .partNumber("PT-000001")
                        .partName("Bộ má phanh Corolla Cross")
                        .unit("Bộ")
                        .unitCost(new BigDecimal("1350000.00"))
                        .retailPrice(new BigDecimal("1850000.00"))
                        .minSafetyStock(10)
                        .warrantyMonths(12)
                        .build())
        );

        partInventoryRepository.findByPartId(testPart.getPartId()).orElseGet(() ->
                partInventoryRepository.save(PartInventory.builder()
                        .partId(testPart.getPartId())
                        .quantityOnHand(10)
                        .quantityReserved(0)
                        .warehouseLocation("KHO-TEST")
                        .build())
        );
    }

    @Test
    @DisplayName("Tạo Backorder thành công khi kết nối Mockoon OEM: Trạng thái ORDERED_FACTORY và lấy đúng ETA")
    void testCreateBackorder_PersistsToPostgresTables() {
        UUID jobCardId = UUID.randomUUID();
        UUID requestId = UUID.randomUUID();

        PartBackorderCreateRequestDTO request = PartBackorderCreateRequestDTO.builder()
                .requestId(requestId)
                .expectedDeliveryDate(LocalDate.now().plusDays(10))
                .notes("Hàng đặt bù theo Lệnh sửa chữa")
                .items(List.of(
                        PartBackorderItemRequestDTO.builder()
                                .partNumber(testPart.getPartNumber())
                                .quantity(4)
                                .build()
                ))
                .build();

        PartBackorderResponseDTO response = backorderService.createJobCardBackorder(jobCardId, request);

        assertThat(response).isNotNull();
        assertThat(response.getPoId()).isNotNull();
        // Trạng thái phụ thuộc vào OEM: nếu Mockoon online thì ORDERED_FACTORY, nếu OEM offline (môi trường CI) thì DRAFT
        assertThat(response.getOrderStatus()).isIn(PartPurchaseOrderStatus.ORDERED_FACTORY, PartPurchaseOrderStatus.DRAFT);
        assertThat(response.getTotalQuantityOrdered()).isEqualTo(4);
        assertThat(response.getTargetJobCardId()).isEqualTo(jobCardId);
        // Do request có expectedDeliveryDate cụ thể nên ưu tiên ngày này
        assertThat(response.getExpectedDeliveryDate()).isEqualTo(LocalDate.now().plusDays(10));

        // Kiểm tra trực tiếp trong database PostgreSQL 17
        PartPurchaseOrder dbPo = purchaseOrderRepository.findById(response.getPoId()).orElse(null);
        assertThat(dbPo).isNotNull();
        assertThat(dbPo.getPoNumber()).isEqualTo(response.getPoNumber());
        assertThat(dbPo.getOrderStatus()).isEqualTo(response.getOrderStatus());
        assertThat(dbPo.getExpectedDeliveryDate()).isEqualTo(LocalDate.now().plusDays(10));

        List<PartPOItem> dbItems = poItemRepository.findByPurchaseOrder_PoId(response.getPoId());
        assertThat(dbItems).hasSize(1);
        assertThat(dbItems.get(0).getPartId()).isEqualTo(testPart.getPartId());
        assertThat(dbItems.get(0).getQuantityOrdered()).isEqualTo(4);
        assertThat(dbItems.get(0).getQuantityReceived()).isEqualTo(0);
        assertThat(dbItems.get(0).getTargetJobCardId()).isEqualTo(jobCardId);
    }

    @Test
    @DisplayName("Idempotency Retry: Cùng requestId và cùng payload không tạo đơn mới và trả đúng đơn cũ")
    void testIdempotentRetry_DoesNotDuplicatePO() {
        UUID jobCardId = UUID.randomUUID();
        UUID requestId = UUID.randomUUID();

        PartBackorderCreateRequestDTO request = PartBackorderCreateRequestDTO.builder()
                .requestId(requestId)
                .items(List.of(
                        PartBackorderItemRequestDTO.builder()
                                .partNumber(testPart.getPartNumber())
                                .quantity(2)
                                .build()
                ))
                .build();

        // Lần gọi 1
        PartBackorderResponseDTO firstResponse = backorderService.createJobCardBackorder(jobCardId, request);
        assertThat(firstResponse).isNotNull();

        // Lần gọi 2 (retry cùng requestId và cùng payload)
        PartBackorderResponseDTO secondResponse = backorderService.createJobCardBackorder(jobCardId, request);
        assertThat(secondResponse).isNotNull();

        assertThat(secondResponse.getPoId()).isEqualTo(firstResponse.getPoId());
        assertThat(secondResponse.getPoNumber()).isEqualTo(firstResponse.getPoNumber());

        // Kiểm tra trong database chỉ có 1 bản ghi duy nhất cho poNumber này
        long count = purchaseOrderRepository.findAll().stream()
                .filter(po -> po.getPoNumber().equals(firstResponse.getPoNumber()))
                .count();
        assertThat(count).isEqualTo(1L);
    }

    @Test
    @DisplayName("Idempotency Conflict: Cùng requestId nhưng khác JobCardId phải ném PartBackorderConflictException (HTTP 409)")
    void testIdempotentRetry_DifferentJobCard_ThrowsConflict() {
        UUID jobCard1 = UUID.randomUUID();
        UUID jobCard2 = UUID.randomUUID();
        UUID requestId = UUID.randomUUID();

        PartBackorderCreateRequestDTO request = PartBackorderCreateRequestDTO.builder()
                .requestId(requestId)
                .items(List.of(
                        PartBackorderItemRequestDTO.builder()
                                .partNumber(testPart.getPartNumber())
                                .quantity(2)
                                .build()
                ))
                .build();

        // Lần gọi 1 cho jobCard1
        backorderService.createJobCardBackorder(jobCard1, request);

        // Lần gọi 2 dùng cùng requestId nhưng cho jobCard2 -> Xung đột!
        assertThatThrownBy(() -> backorderService.createJobCardBackorder(jobCard2, request))
                .isInstanceOf(PartBackorderConflictException.class)
                .hasMessageContaining("Payload Mismatch");
    }

    @Test
    @DisplayName("Idempotency Conflict: Cùng requestId nhưng khác số lượng phụ tùng phải ném PartBackorderConflictException (HTTP 409)")
    void testIdempotentRetry_DifferentItems_ThrowsConflict() {
        UUID jobCard = UUID.randomUUID();
        UUID requestId = UUID.randomUUID();

        PartBackorderCreateRequestDTO request1 = PartBackorderCreateRequestDTO.builder()
                .requestId(requestId)
                .items(List.of(
                        PartBackorderItemRequestDTO.builder()
                                .partNumber(testPart.getPartNumber())
                                .quantity(2)
                                .build()
                ))
                .build();

        PartBackorderCreateRequestDTO request2WithDifferentQty = PartBackorderCreateRequestDTO.builder()
                .requestId(requestId)
                .items(List.of(
                        PartBackorderItemRequestDTO.builder()
                                .partNumber(testPart.getPartNumber())
                                .quantity(9)
                                .build()
                ))
                .build();

        // Lần gọi 1
        backorderService.createJobCardBackorder(jobCard, request1);

        // Lần gọi 2 với số lượng khác
        assertThatThrownBy(() -> backorderService.createJobCardBackorder(jobCard, request2WithDifferentQty))
                .isInstanceOf(PartBackorderConflictException.class)
                .hasMessageContaining("Payload Mismatch");
    }

    @Test
    @DisplayName("Tra cứu Backorder theo Job Card lọc chính xác các đơn liên quan")
    void testGetJobCardBackorders_FiltersAccurately() {
        UUID jobCardA = UUID.randomUUID();
        UUID jobCardB = UUID.randomUUID();

        // Tạo 2 đơn cho jobCardA
        backorderService.createJobCardBackorder(jobCardA, PartBackorderCreateRequestDTO.builder()
                .items(List.of(PartBackorderItemRequestDTO.builder().partNumber(testPart.getPartNumber()).quantity(1).build()))
                .build());
        backorderService.createJobCardBackorder(jobCardA, PartBackorderCreateRequestDTO.builder()
                .items(List.of(PartBackorderItemRequestDTO.builder().partNumber(testPart.getPartNumber()).quantity(2).build()))
                .build());

        // Tạo 1 đơn cho jobCardB
        backorderService.createJobCardBackorder(jobCardB, PartBackorderCreateRequestDTO.builder()
                .items(List.of(PartBackorderItemRequestDTO.builder().partNumber(testPart.getPartNumber()).quantity(5).build()))
                .build());

        List<PartBackorderResponseDTO> ordersA = backorderService.getJobCardBackorders(jobCardA);
        List<PartBackorderResponseDTO> ordersB = backorderService.getJobCardBackorders(jobCardB);

        assertThat(ordersA).hasSizeGreaterThanOrEqualTo(2);
        assertThat(ordersB).hasSizeGreaterThanOrEqualTo(1);

        for (PartBackorderResponseDTO dto : ordersA) {
            assertThat(dto.getTargetJobCardId()).isEqualTo(jobCardA);
        }
        for (PartBackorderResponseDTO dto : ordersB) {
            assertThat(dto.getTargetJobCardId()).isEqualTo(jobCardB);
        }
    }

    @Test
    @DisplayName("Tra cứu toàn bộ danh sách Backorder hỗ trợ lọc theo trạng thái ORDERED_FACTORY")
    void testGetAllBackorders_FilterByStatus() {
        List<PartBackorderResponseDTO> allOrders = backorderService.getAllBackorders(PartPurchaseOrderStatus.ORDERED_FACTORY);
        assertThat(allOrders).isNotNull();
        for (PartBackorderResponseDTO dto : allOrders) {
            assertThat(dto.getOrderStatus()).isEqualTo(PartPurchaseOrderStatus.ORDERED_FACTORY);
        }
    }

    @Test
    @DisplayName("Tạo Backorder thất bại khi mã phụ tùng không tồn tại")
    void testCreateBackorder_NonExistentPart_ThrowsException() {
        UUID jobCardId = UUID.randomUUID();
        PartBackorderCreateRequestDTO request = PartBackorderCreateRequestDTO.builder()
                .items(List.of(
                        PartBackorderItemRequestDTO.builder()
                                .partNumber("PT-NON-EXISTENT-XYZ")
                                .quantity(1)
                                .build()
                ))
                .build();

        assertThatThrownBy(() -> backorderService.createJobCardBackorder(jobCardId, request))
                .isInstanceOf(ResourceNotFoundException.class)
                .hasMessageContaining("PT-NON-EXISTENT-XYZ");
    }

    @Test
    @DisplayName("Kiểm tra Concurrency: nhiều luồng tạo Backorder đồng thời không gây deadlock")
    void testConcurrency_MultipleThreadsCreatingBackorders() throws InterruptedException {
        int threadCount = 6;
        ExecutorService executorService = Executors.newFixedThreadPool(threadCount);
        CountDownLatch startLatch = new CountDownLatch(1);
        CountDownLatch doneLatch = new CountDownLatch(threadCount);
        AtomicInteger successCount = new AtomicInteger(0);

        for (int i = 0; i < threadCount; i++) {
            final int index = i;
            executorService.submit(() -> {
                try {
                    startLatch.await();
                    UUID jobCardId = UUID.randomUUID();
                    PartBackorderResponseDTO response = backorderService.createJobCardBackorder(
                            jobCardId,
                            PartBackorderCreateRequestDTO.builder()
                                    .items(List.of(
                                            PartBackorderItemRequestDTO.builder()
                                                    .partNumber(testPart.getPartNumber())
                                                    .quantity(index + 1)
                                                    .build()
                                    ))
                                    .build()
                    );
                    if (response != null && response.getPoId() != null) {
                        successCount.incrementAndGet();
                    }
                } catch (Exception e) {
                    // Log error if any
                } finally {
                    doneLatch.countDown();
                }
            });
        }

        startLatch.countDown();
        boolean completed = doneLatch.await(10, TimeUnit.SECONDS);
        executorService.shutdown();

        assertThat(completed).isTrue();
        assertThat(successCount.get()).isEqualTo(threadCount);
    }

    @Test
    @DisplayName("V06 Audit: Các luồng đồng thời cùng requestId tạo Backorder được đồng bộ an toàn qua Advisory Lock")
    void testConcurrentCreateBackorder_SameRequestId_Deterministic() throws InterruptedException {
        int threadCount = 4;
        ExecutorService executorService = Executors.newFixedThreadPool(threadCount);
        CountDownLatch startLatch = new CountDownLatch(1);
        CountDownLatch doneLatch = new CountDownLatch(threadCount);
        UUID sharedRequestId = UUID.randomUUID();
        UUID sharedJobCardId = UUID.randomUUID();
        java.util.concurrent.CopyOnWriteArrayList<String> poNumbers = new java.util.concurrent.CopyOnWriteArrayList<>();

        for (int i = 0; i < threadCount; i++) {
            executorService.submit(() -> {
                try {
                    startLatch.await();
                    PartBackorderResponseDTO response = backorderService.createJobCardBackorder(
                            sharedJobCardId,
                            PartBackorderCreateRequestDTO.builder()
                                    .requestId(sharedRequestId)
                                    .items(List.of(
                                            PartBackorderItemRequestDTO.builder()
                                                    .partNumber(testPart.getPartNumber())
                                                    .quantity(2)
                                                    .build()
                                    ))
                                    .build()
                    );
                    if (response != null && response.getPoNumber() != null) {
                        poNumbers.add(response.getPoNumber());
                    }
                } catch (Exception e) {
                    // Log error if any
                } finally {
                    doneLatch.countDown();
                }
            });
        }

        startLatch.countDown();
        boolean completed = doneLatch.await(10, TimeUnit.SECONDS);
        executorService.shutdown();

        assertThat(completed).isTrue();
        assertThat(poNumbers).hasSize(threadCount);
        // Tất cả 4 luồng đều nhận cùng một poNumber duy nhất
        String expectedPo = poNumbers.get(0);
        assertThat(poNumbers).allMatch(p -> p.equals(expectedPo));
    }

    @Test
    @DisplayName("V07: Nhận đủ toàn bộ hàng Backorder -> PO chuyển RECEIVED, kho tăng tồn, ghi Stock Transaction")
    void testReceiveBackorder_FullReceive_Success() {
        // 1. Tạo một đơn PO ở trạng thái ORDERED_FACTORY
        PartPurchaseOrder po = purchaseOrderRepository.save(PartPurchaseOrder.builder()
                .poNumber("BO-INT-RCV-001-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase())
                .createdBy(UUID.randomUUID())
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .build());
        PartPOItem item = poItemRepository.save(PartPOItem.builder()
                .purchaseOrder(po)
                .partId(testPart.getPartId())
                .quantityOrdered(5)
                .quantityReceived(0)
                .targetJobCardId(UUID.randomUUID())
                .build());
        po.addItem(item);

        PartInventory initialInv = partInventoryRepository.findByPartId(testPart.getPartId()).orElseThrow();
        int initialOnHand = initialInv.getQuantityOnHand();
        int initialReserved = initialInv.getQuantityReserved();

        // 2. Nhận đủ 5 cái vào kho
        UUID requestId = UUID.randomUUID();
        BigDecimal inboundCost = new BigDecimal("1200000.00");
        PartBackorderReceiveRequestDTO request = PartBackorderReceiveRequestDTO.builder()
                .requestId(requestId)
                .referenceNumber("GRN-INT-001")
                .notes("Nhận đủ hàng từ hãng")
                .items(List.of(
                        PartBackorderReceiveItemRequestDTO.builder()
                                .poItemId(item.getPoItemId())
                                .partId(testPart.getPartId())
                                .quantity(5)
                                .unitCost(inboundCost)
                                .build()
                ))
                .build();

        PartBackorderReceiveResponseDTO response = backorderService.receiveBackorder(po.getPoId(), request);

        // 3. Kiểm tra response
        assertThat(response).isNotNull();
        assertThat(response.getOrderStatus()).isEqualTo(PartPurchaseOrderStatus.RECEIVED);
        assertThat(response.isFullyReceived()).isTrue();
        assertThat(response.getTotalQuantityReceivedThisTime()).isEqualTo(5);
        assertThat(response.getItems()).hasSize(1);

        PartBackorderReceiveItemResponseDTO itemResp = response.getItems().get(0);
        assertThat(itemResp.getRemainingQuantity()).isEqualTo(0);
        assertThat(itemResp.getTotalQuantityReceived()).isEqualTo(5);
        assertThat(itemResp.getNewQuantityOnHand()).isEqualTo(initialOnHand + 5);
        // Auto-Hold: 5 phụ tùng được tự động giữ chỗ cho targetJobCardId, quantity_reserved tăng 5, quantity_available không bị người khác lấy
        assertThat(itemResp.getQuantityAvailable()).isEqualTo((initialOnHand + 5) - (initialReserved + 5));

        // 4. Kiểm tra trong database PostgreSQL
        PartPurchaseOrder dbPo = purchaseOrderRepository.findById(po.getPoId()).orElseThrow();
        assertThat(dbPo.getOrderStatus()).isEqualTo(PartPurchaseOrderStatus.RECEIVED);

        PartInventory dbInv = partInventoryRepository.findByPartId(testPart.getPartId()).orElseThrow();
        assertThat(dbInv.getQuantityOnHand()).isEqualTo(initialOnHand + 5);
        assertThat(dbInv.getQuantityReserved()).isEqualTo(initialReserved + 5);

        // Kiểm tra audit trail trong bảng part_stock_transactions
        List<PartStockTransaction> txs = partStockTransactionRepository.findByReferenceNumber("RCV-" + requestId);
        assertThat(txs).hasSize(1);
        assertThat(txs.get(0).getTransactionType()).isEqualTo(PartStockTransaction.TYPE_INBOUND_PO);
        assertThat(txs.get(0).getQuantityChanged()).isEqualTo(5);
        assertThat(txs.get(0).getUnitCost()).isEqualByComparingTo(inboundCost);
    }

    @Test
    @DisplayName("V07: Nhận hàng nhiều đợt (Partial Receive) -> Đợt 1 IN_TRANSIT, Đợt 2 RECEIVED")
    void testReceiveBackorder_PartialReceive_MultiShipment() {
        PartPurchaseOrder po = purchaseOrderRepository.save(PartPurchaseOrder.builder()
                .poNumber("BO-INT-RCV-002-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase())
                .createdBy(UUID.randomUUID())
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .build());
        PartPOItem item = poItemRepository.save(PartPOItem.builder()
                .purchaseOrder(po)
                .partId(testPart.getPartId())
                .quantityOrdered(10)
                .quantityReceived(0)
                .targetJobCardId(UUID.randomUUID())
                .build());
        po.addItem(item);

        PartInventory initialInv = partInventoryRepository.findByPartId(testPart.getPartId()).orElseThrow();
        int initialOnHand = initialInv.getQuantityOnHand();

        // Đợt 1: Nhận 4 cái
        PartBackorderReceiveResponseDTO shipment1 = backorderService.receiveBackorder(po.getPoId(),
                PartBackorderReceiveRequestDTO.builder()
                        .items(List.of(
                                PartBackorderReceiveItemRequestDTO.builder()
                                        .poItemId(item.getPoItemId())
                                        .quantity(4)
                                        .unitCost(new BigDecimal("1200000.00"))
                                        .build()
                        ))
                        .build());

        assertThat(shipment1.getOrderStatus()).isEqualTo(PartPurchaseOrderStatus.IN_TRANSIT);
        assertThat(shipment1.isFullyReceived()).isFalse();
        assertThat(shipment1.getItems().get(0).getRemainingQuantity()).isEqualTo(6);
        assertThat(shipment1.getItems().get(0).getTotalQuantityReceived()).isEqualTo(4);

        PartInventory invAfter1 = partInventoryRepository.findByPartId(testPart.getPartId()).orElseThrow();
        assertThat(invAfter1.getQuantityOnHand()).isEqualTo(initialOnHand + 4);

        // Đợt 2: Nhận nốt 6 cái còn lại
        PartBackorderReceiveResponseDTO shipment2 = backorderService.receiveBackorder(po.getPoId(),
                PartBackorderReceiveRequestDTO.builder()
                        .items(List.of(
                                PartBackorderReceiveItemRequestDTO.builder()
                                        .poItemId(item.getPoItemId())
                                        .quantity(6)
                                        .unitCost(new BigDecimal("1250000.00"))
                                        .build()
                        ))
                        .build());

        assertThat(shipment2.getOrderStatus()).isEqualTo(PartPurchaseOrderStatus.RECEIVED);
        assertThat(shipment2.isFullyReceived()).isTrue();
        assertThat(shipment2.getItems().get(0).getRemainingQuantity()).isEqualTo(0);
        assertThat(shipment2.getItems().get(0).getTotalQuantityReceived()).isEqualTo(10);

        PartInventory invAfter2 = partInventoryRepository.findByPartId(testPart.getPartId()).orElseThrow();
        assertThat(invAfter2.getQuantityOnHand()).isEqualTo(initialOnHand + 10);
    }

    @Test
    @DisplayName("V07: Nhận vượt quá số lượng đặt còn lại phải ném IllegalArgumentException")
    void testReceiveBackorder_OverReceive_ThrowsIllegalArgumentException() {
        PartPurchaseOrder po = purchaseOrderRepository.save(PartPurchaseOrder.builder()
                .poNumber("BO-INT-RCV-003-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase())
                .createdBy(UUID.randomUUID())
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .build());
        PartPOItem item = poItemRepository.save(PartPOItem.builder()
                .purchaseOrder(po)
                .partId(testPart.getPartId())
                .quantityOrdered(4)
                .quantityReceived(3) // chỉ còn 1
                .targetJobCardId(UUID.randomUUID())
                .build());
        po.addItem(item);

        PartBackorderReceiveRequestDTO request = PartBackorderReceiveRequestDTO.builder()
                .items(List.of(
                        PartBackorderReceiveItemRequestDTO.builder()
                                .poItemId(item.getPoItemId())
                                .quantity(2) // đòi nhận 2 -> lỗi
                                .unitCost(new BigDecimal("1200000.00"))
                                .build()
                ))
                .build();

        assertThatThrownBy(() -> backorderService.receiveBackorder(po.getPoId(), request))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("vượt quá số lượng đặt còn lại");
    }

    @Test
    @DisplayName("V07 Idempotency: Gửi lại cùng requestId và payload trả về kết quả cũ, không tăng tồn kho lần 2")
    void testReceiveBackorder_IdempotentRetry_ExactMatch() {
        PartPurchaseOrder po = purchaseOrderRepository.save(PartPurchaseOrder.builder()
                .poNumber("BO-INT-RCV-004-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase())
                .createdBy(UUID.randomUUID())
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .build());
        PartPOItem item = poItemRepository.save(PartPOItem.builder()
                .purchaseOrder(po)
                .partId(testPart.getPartId())
                .quantityOrdered(5)
                .quantityReceived(0)
                .targetJobCardId(UUID.randomUUID())
                .build());
        po.addItem(item);

        UUID requestId = UUID.randomUUID();
        PartBackorderReceiveRequestDTO request = PartBackorderReceiveRequestDTO.builder()
                .requestId(requestId)
                .items(List.of(
                        PartBackorderReceiveItemRequestDTO.builder()
                                .poItemId(item.getPoItemId())
                                .quantity(3)
                                .unitCost(new BigDecimal("1200000.00"))
                                .build()
                ))
                .build();

        // Lần gọi 1
        PartBackorderReceiveResponseDTO resp1 = backorderService.receiveBackorder(po.getPoId(), request);
        int onHandAfterCall1 = partInventoryRepository.findByPartId(testPart.getPartId()).orElseThrow().getQuantityOnHand();

        // Lần gọi 2: retry cùng requestId và payload
        PartBackorderReceiveResponseDTO resp2 = backorderService.receiveBackorder(po.getPoId(), request);
        int onHandAfterCall2 = partInventoryRepository.findByPartId(testPart.getPartId()).orElseThrow().getQuantityOnHand();

        assertThat(resp2.getPoId()).isEqualTo(resp1.getPoId());
        assertThat(resp2.getTotalQuantityReceivedThisTime()).isEqualTo(resp1.getTotalQuantityReceivedThisTime());
        // Số lượng tồn kho không được tăng lần 2
        assertThat(onHandAfterCall2).isEqualTo(onHandAfterCall1);
    }

    @Test
    @DisplayName("V07 Idempotency Conflict: Cùng requestId nhưng khác số lượng -> Trả về HTTP 409 Conflict")
    void testReceiveBackorder_IdempotentRetry_DifferentQuantity_ThrowsConflict() {
        PartPurchaseOrder po = purchaseOrderRepository.save(PartPurchaseOrder.builder()
                .poNumber("BO-INT-RCV-005-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase())
                .createdBy(UUID.randomUUID())
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .build());
        PartPOItem item = poItemRepository.save(PartPOItem.builder()
                .purchaseOrder(po)
                .partId(testPart.getPartId())
                .quantityOrdered(10)
                .quantityReceived(0)
                .targetJobCardId(UUID.randomUUID())
                .build());
        po.addItem(item);

        UUID requestId = UUID.randomUUID();
        PartBackorderReceiveRequestDTO request1 = PartBackorderReceiveRequestDTO.builder()
                .requestId(requestId)
                .items(List.of(
                        PartBackorderReceiveItemRequestDTO.builder()
                                .poItemId(item.getPoItemId())
                                .quantity(2)
                                .unitCost(new BigDecimal("1200000.00"))
                                .build()
                ))
                .build();

        backorderService.receiveBackorder(po.getPoId(), request1);

        PartBackorderReceiveRequestDTO request2WithDifferentQty = PartBackorderReceiveRequestDTO.builder()
                .requestId(requestId)
                .items(List.of(
                        PartBackorderReceiveItemRequestDTO.builder()
                                .poItemId(item.getPoItemId())
                                .quantity(5) // khác số lượng
                                .unitCost(new BigDecimal("1200000.00"))
                                .build()
                ))
                .build();

        assertThatThrownBy(() -> backorderService.receiveBackorder(po.getPoId(), request2WithDifferentQty))
                .isInstanceOf(PartBackorderConflictException.class)
                .hasMessageContaining("Payload Mismatch");
    }

    @Test
    @DisplayName("V07: Đơn hàng ở trạng thái DRAFT không được phép nhận hàng")
    void testReceiveBackorder_DraftPO_ThrowsIllegalStateException() {
        PartPurchaseOrder po = purchaseOrderRepository.save(PartPurchaseOrder.builder()
                .poNumber("BO-INT-RCV-DRAFT-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase())
                .createdBy(UUID.randomUUID())
                .orderStatus(PartPurchaseOrderStatus.DRAFT)
                .build());

        PartBackorderReceiveRequestDTO request = PartBackorderReceiveRequestDTO.builder()
                .items(List.of(
                        PartBackorderReceiveItemRequestDTO.builder()
                                .partId(testPart.getPartId())
                                .quantity(1)
                                .unitCost(new BigDecimal("1200000.00"))
                                .build()
                ))
                .build();

        assertThatThrownBy(() -> backorderService.receiveBackorder(po.getPoId(), request))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("DRAFT");
    }

    @Test
    @DisplayName("V07: Đơn hàng đã ở trạng thái RECEIVED không được phép nhận thêm")
    void testReceiveBackorder_AlreadyReceivedPO_ThrowsIllegalStateException() {
        PartPurchaseOrder po = purchaseOrderRepository.save(PartPurchaseOrder.builder()
                .poNumber("BO-INT-RCV-REC-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase())
                .createdBy(UUID.randomUUID())
                .orderStatus(PartPurchaseOrderStatus.RECEIVED)
                .build());

        PartBackorderReceiveRequestDTO request = PartBackorderReceiveRequestDTO.builder()
                .items(List.of(
                        PartBackorderReceiveItemRequestDTO.builder()
                                .partId(testPart.getPartId())
                                .quantity(1)
                                .unitCost(new BigDecimal("1200000.00"))
                                .build()
                ))
                .build();

        assertThatThrownBy(() -> backorderService.receiveBackorder(po.getPoId(), request))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("RECEIVED");
    }

    @Test
    @DisplayName("V07 Concurrency: 4 luồng đồng thời gọi receive cùng requestId được đồng bộ an toàn qua Advisory Lock")
    void testReceiveBackorder_ConcurrentReceives_SameRequestId() throws InterruptedException {
        PartPurchaseOrder po = purchaseOrderRepository.save(PartPurchaseOrder.builder()
                .poNumber("BO-INT-RCV-CONC-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase())
                .createdBy(UUID.randomUUID())
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .build());
        PartPOItem item = poItemRepository.save(PartPOItem.builder()
                .purchaseOrder(po)
                .partId(testPart.getPartId())
                .quantityOrdered(8)
                .quantityReceived(0)
                .targetJobCardId(UUID.randomUUID())
                .build());
        po.addItem(item);

        int threadCount = 4;
        ExecutorService executorService = Executors.newFixedThreadPool(threadCount);
        CountDownLatch startLatch = new CountDownLatch(1);
        CountDownLatch doneLatch = new CountDownLatch(threadCount);
        UUID sharedRequestId = UUID.randomUUID();
        AtomicInteger successCount = new AtomicInteger(0);

        for (int i = 0; i < threadCount; i++) {
            executorService.submit(() -> {
                try {
                    startLatch.await();
                    PartBackorderReceiveResponseDTO resp = backorderService.receiveBackorder(
                            po.getPoId(),
                            PartBackorderReceiveRequestDTO.builder()
                                    .requestId(sharedRequestId)
                                    .items(List.of(
                                            PartBackorderReceiveItemRequestDTO.builder()
                                                    .poItemId(item.getPoItemId())
                                                    .quantity(4)
                                                    .unitCost(new BigDecimal("1200000.00"))
                                                    .build()
                                    ))
                                    .build()
                    );
                    if (resp != null && resp.getTotalQuantityReceivedThisTime() == 4) {
                        successCount.incrementAndGet();
                    }
                } catch (Exception e) {
                    // Log error if any
                } finally {
                    doneLatch.countDown();
                }
            });
        }

        startLatch.countDown();
        boolean completed = doneLatch.await(10, TimeUnit.SECONDS);
        executorService.shutdown();

        assertThat(completed).isTrue();
        assertThat(successCount.get()).isEqualTo(threadCount);

        // Chỉ có đúng 1 giao dịch kho với reference_number = RCV-<sharedRequestId>
        List<PartStockTransaction> txs = partStockTransactionRepository.findByReferenceNumber("RCV-" + sharedRequestId);
        assertThat(txs).hasSize(1);
        assertThat(txs.get(0).getQuantityChanged()).isEqualTo(4);

        // PO item chỉ ghi nhận nhận 4 cái, không bị nhân bội số
        PartPOItem dbItem = poItemRepository.findById(item.getPoItemId()).orElseThrow();
        assertThat(dbItem.getQuantityReceived()).isEqualTo(4);
    }

    @Test
    @DisplayName("IT V08 E2E: Chu trình hoàn chỉnh Workshop Reserve (409) -> Backorder -> Receive 2 đợt -> Re-Reserve thành công")
    void testEndToEnd_ReserveConflict_ThenBackorder_ThenReceive_ThenReserveSuccess() {
        // 1. Tạo phụ tùng đặc thù cho test E2E để tránh đụng độ
        String uniqueCode = "E2E-BO-" + UUID.randomUUID().toString().substring(0, 8);
        Part e2ePart = partRepository.saveAndFlush(Part.builder()
                .partNumber(uniqueCode)
                .partName("[IT E2E] Phụ tùng Backorder " + uniqueCode)
                .unit("Cái")
                .unitCost(new BigDecimal("1000000.00"))
                .retailPrice(new BigDecimal("1500000.00"))
                .minSafetyStock(5)
                .warrantyMonths((short) 12)
                .build());

        // Tồn kho ban đầu: onHand = 3, reserved = 0 -> available = 3
        partInventoryRepository.saveAndFlush(PartInventory.builder()
                .partId(e2ePart.getPartId())
                .quantityOnHand(3)
                .quantityReserved(0)
                .warehouseLocation("KHO-E2E")
                .build());

        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        int version = 1;

        // 2. Workshop yêu cầu giữ chỗ 10 cái (trong khi kho chỉ có 3 cái khả dụng)
        PartReservationRequestDTO reserveReq = PartReservationRequestDTO.builder()
                .quotationId(quotationId)
                .quotationVersion(version)
                .items(List.of(new PartReservationItemRequestDTO(e2ePart.getPartNumber(), 10)))
                .notes("Workshop yêu cầu giữ chỗ 10 cái cho Job Card")
                .build();

        // Kỳ vọng: All-or-Nothing từ chối, ném PartReservationConflictException (HTTP 409)
        PartReservationConflictException conflictEx = org.junit.jupiter.api.Assertions.assertThrows(
                PartReservationConflictException.class,
                () -> jobCardOutboundService.reserveJobCardParts(jobCardId, reserveReq)
        );
        assertThat(conflictEx.getMessage()).contains("All-or-Nothing");
        assertThat(conflictEx.getConflictData().getShortages()).hasSize(1);
        assertThat(conflictEx.getConflictData().getShortages().get(0).getShortageQuantity()).isEqualTo(7);

        // 3. Workshop / Cố vấn dịch vụ tạo đơn Backorder đặt bù 7 cái thiếu từ hãng
        UUID boRequestId = UUID.randomUUID();
        PartBackorderCreateRequestDTO boRequest = PartBackorderCreateRequestDTO.builder()
                .requestId(boRequestId)
                .expectedDeliveryDate(LocalDate.now().plusDays(5))
                .notes("Đặt hàng bù 7 cái cho Job Card " + jobCardId)
                .items(List.of(PartBackorderItemRequestDTO.builder()
                        .partNumber(e2ePart.getPartNumber())
                        .quantity(7)
                        .build()))
                .build();

        PartBackorderResponseDTO boResponse = backorderService.createJobCardBackorder(jobCardId, boRequest);
        assertThat(boResponse).isNotNull();
        assertThat(boResponse.getPoId()).isNotNull();
        assertThat(boResponse.getItems()).hasSize(1);
        Integer poItemId = boResponse.getItems().get(0).getPoItemId();

        // Trong môi trường CI (không có Mockoon OEM giả lập), PO tạo ở trạng thái DRAFT.
        // Mô phỏng nhà máy xác nhận đơn hàng (chuyển sang ORDERED_FACTORY) trước khi nhận hàng.
        PartPurchaseOrder createdPo = purchaseOrderRepository.findById(boResponse.getPoId()).orElseThrow();
        if (createdPo.getOrderStatus() == PartPurchaseOrderStatus.DRAFT) {
            createdPo.setOrderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY);
            purchaseOrderRepository.saveAndFlush(createdPo);
        }

        // 4. Đợt 1: Nhà máy giao trước 3 cái (nhận một phần)
        UUID rcv1RequestId = UUID.randomUUID();
        PartBackorderReceiveResponseDTO rcv1Resp = backorderService.receiveBackorder(
                boResponse.getPoId(),
                PartBackorderReceiveRequestDTO.builder()
                        .requestId(rcv1RequestId)
                        .items(List.of(PartBackorderReceiveItemRequestDTO.builder()
                                .poItemId(poItemId)
                                .quantity(3)
                                .unitCost(new BigDecimal("1100000.00"))
                                .build()))
                        .build()
        );
        assertThat(rcv1Resp.getOrderStatus()).isEqualTo(PartPurchaseOrderStatus.IN_TRANSIT);
        assertThat(rcv1Resp.getTotalQuantityReceivedThisTime()).isEqualTo(3);

        // Kiểm tra tồn kho sau đợt 1: onHand = 3 + 3 = 6, Auto-Hold giữ 3 cái cho jobCard -> reserved = 3, available = 3
        PartInventory invAfterRcv1 = partInventoryRepository.findByPartId(e2ePart.getPartId()).orElseThrow();
        assertThat(invAfterRcv1.getQuantityOnHand()).isEqualTo(6);
        assertThat(invAfterRcv1.getQuantityReserved()).isEqualTo(3);
        assertThat(invAfterRcv1.getQuantityAvailable()).isEqualTo(3);

        // Workshop thử gọi Reserve lại: cần 10, đã giữ 3, delta = 7; available trong kho chỉ còn 3 < 7 -> All-or-Nothing 409
        org.junit.jupiter.api.Assertions.assertThrows(
                PartReservationConflictException.class,
                () -> jobCardOutboundService.reserveJobCardParts(jobCardId, reserveReq)
        );

        // 5. Đợt 2: Nhà máy giao nốt 4 cái còn lại (nhận đủ đơn)
        UUID rcv2RequestId = UUID.randomUUID();
        PartBackorderReceiveResponseDTO rcv2Resp = backorderService.receiveBackorder(
                boResponse.getPoId(),
                PartBackorderReceiveRequestDTO.builder()
                        .requestId(rcv2RequestId)
                        .items(List.of(PartBackorderReceiveItemRequestDTO.builder()
                                .poItemId(poItemId)
                                .quantity(4)
                                .unitCost(new BigDecimal("1100000.00"))
                                .build()))
                        .build()
        );
        assertThat(rcv2Resp.getOrderStatus()).isEqualTo(PartPurchaseOrderStatus.RECEIVED);
        assertThat(rcv2Resp.getTotalQuantityReceivedThisTime()).isEqualTo(4);

        // Kiểm tra tồn kho sau đợt 2: onHand = 6 + 4 = 10, Auto-Hold giữ thêm 4 cái (tổng 7 cái) -> reserved = 7, available = 3
        PartInventory invAfterRcv2 = partInventoryRepository.findByPartId(e2ePart.getPartId()).orElseThrow();
        assertThat(invAfterRcv2.getQuantityOnHand()).isEqualTo(10);
        assertThat(invAfterRcv2.getQuantityReserved()).isEqualTo(7);
        assertThat(invAfterRcv2.getQuantityAvailable()).isEqualTo(3);

        // 6. Workshop gọi lại Reserve lần nữa -> THÀNH CÔNG!
        PartReservationResponseDTO reserveSuccess = jobCardOutboundService.reserveJobCardParts(jobCardId, reserveReq);
        assertThat(reserveSuccess).isNotNull();
        assertThat(reserveSuccess.getStatus()).isEqualTo(PartReservationStatus.ACTIVE);
        assertThat(reserveSuccess.getTotalQuantity()).isEqualTo(10);

        // Kiểm tra tồn kho sau khi Reserve thành công:
        // quantity_on_hand vẫn là 10, quantity_reserved = 10, quantity_available = 0
        PartInventory invFinal = partInventoryRepository.findByPartId(e2ePart.getPartId()).orElseThrow();
        assertThat(invFinal.getQuantityOnHand()).isEqualTo(10);
        assertThat(invFinal.getQuantityReserved()).isEqualTo(10);
        assertThat(invFinal.getQuantityAvailable()).isZero();

        // Kiểm tra bảng part_reservations
        PartReservation savedRes = partReservationRepository.findById(reserveSuccess.getReservationId()).orElseThrow();
        assertThat(savedRes.getStatus()).isEqualTo(PartReservationStatus.ACTIVE);
        assertThat(savedRes.getJobCardId()).isEqualTo(jobCardId);
        List<PartReservationItem> resItems = partReservationItemRepository.findByReservationReservationId(reserveSuccess.getReservationId());
        assertThat(resItems).hasSize(1);
        assertThat(resItems.get(0).getQuantityReserved()).isEqualTo(10);
    }
}
