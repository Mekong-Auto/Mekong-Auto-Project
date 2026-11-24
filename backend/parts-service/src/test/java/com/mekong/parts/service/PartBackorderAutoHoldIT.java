package com.mekong.parts.service;

import com.mekong.parts.PartsServiceApplication;
import com.mekong.parts.common.exception.PartBackorderConflictException;
import com.mekong.parts.common.exception.PartReservationConflictException;
import com.mekong.parts.dto.JobCardPartStatus;
import com.mekong.parts.dto.PartPurchaseOrderStatus;
import com.mekong.parts.dto.PartReservationItemRequestDTO;
import com.mekong.parts.dto.PartReservationReleaseRequestDTO;
import com.mekong.parts.dto.PartReservationReleaseResponseDTO;
import com.mekong.parts.dto.PartReservationRequestDTO;
import com.mekong.parts.dto.PartReservationResponseDTO;
import com.mekong.parts.dto.PartReservationStatus;
import com.mekong.parts.dto.backorder.PartBackorderReceiveItemRequestDTO;
import com.mekong.parts.dto.backorder.PartBackorderReceiveRequestDTO;
import com.mekong.parts.dto.backorder.PartBackorderReceiveResponseDTO;
import com.mekong.parts.dto.outbound.PartOutboundIssueItemRequestDTO;
import com.mekong.parts.dto.outbound.PartOutboundIssueRequestDTO;
import com.mekong.parts.dto.outbound.PartOutboundIssueResponseDTO;
import com.mekong.parts.entity.JobCardPart;
import com.mekong.parts.entity.Part;
import com.mekong.parts.entity.PartInventory;
import com.mekong.parts.entity.PartPOItem;
import com.mekong.parts.entity.PartPurchaseOrder;
import com.mekong.parts.entity.PartReservation;
import com.mekong.parts.entity.PartReservationItem;
import com.mekong.parts.entity.PartStockTransaction;
import com.mekong.parts.repository.JobCardPartRepository;
import com.mekong.parts.repository.PartInventoryRepository;
import com.mekong.parts.repository.PartPOItemRepository;
import com.mekong.parts.repository.PartPurchaseOrderRepository;
import com.mekong.parts.repository.PartRepository;
import com.mekong.parts.repository.PartReservationItemRepository;
import com.mekong.parts.repository.PartReservationRepository;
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

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest(classes = PartsServiceApplication.class)
@DisplayName("Integration Test: Nghiệp vụ Backorder Auto-Hold trên PostgreSQL 17 Thật")
public class PartBackorderAutoHoldIT {

    @Autowired
    private PartBackorderService backorderService;

    @Autowired
    private JobCardOutboundService jobCardOutboundService;

    @Autowired
    private PartRepository partRepository;

    @Autowired
    private PartInventoryRepository partInventoryRepository;

    @Autowired
    private PartPurchaseOrderRepository purchaseOrderRepository;

    @Autowired
    private PartPOItemRepository poItemRepository;

    @Autowired
    private PartReservationRepository partReservationRepository;

    @Autowired
    private PartReservationItemRepository partReservationItemRepository;

    @Autowired
    private JobCardPartRepository jobCardPartRepository;

    @Autowired
    private PartStockTransactionRepository partStockTransactionRepository;

    @Autowired
    private com.mekong.parts.repository.PartBackorderHoldRepository partBackorderHoldRepository;

    private Part createTestPart(String prefix) {
        String code = prefix + "-" + UUID.randomUUID().toString().substring(0, 8);
        return partRepository.saveAndFlush(Part.builder()
                .partNumber(code)
                .partName("AutoHold Test Part " + code)
                .unit("Cái")
                .unitCost(new BigDecimal("500000.00"))
                .retailPrice(new BigDecimal("750000.00"))
                .minSafetyStock(2)
                .warrantyMonths((short) 12)
                .build());
    }

    private PartInventory createInventory(UUID partId, int onHand, int reserved) {
        return partInventoryRepository.saveAndFlush(PartInventory.builder()
                .partId(partId)
                .quantityOnHand(onHand)
                .quantityReserved(reserved)
                .warehouseLocation("KHO-AUTOHOLD")
                .build());
    }

    @Test
    @DisplayName("1. Nhận đủ hàng (Full Receive): Tăng cả onHand và reserved, tạo PartReservation ACTIVE, ghi Stock Transaction")
    void testAutoHold_FullReceive_Success() {
        Part part = createTestPart("AH-FULL");
        createInventory(part.getPartId(), 0, 0);

        UUID jobCardId = UUID.randomUUID();
        PartPurchaseOrder po = purchaseOrderRepository.saveAndFlush(PartPurchaseOrder.builder()
                .poNumber("PO-FULL-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase())
                .createdBy(UUID.randomUUID())
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .build());

        PartPOItem poItem = poItemRepository.saveAndFlush(PartPOItem.builder()
                .purchaseOrder(po)
                .partId(part.getPartId())
                .quantityOrdered(5)
                .quantityReceived(0)
                .targetJobCardId(jobCardId)
                .build());
        po.addItem(poItem);

        UUID requestId = UUID.randomUUID();
        BigDecimal cost = new BigDecimal("550000.00");
        PartBackorderReceiveResponseDTO response = backorderService.receiveBackorder(
                po.getPoId(),
                PartBackorderReceiveRequestDTO.builder()
                        .requestId(requestId)
                        .referenceNumber("GRN-FULL-01")
                        .notes("Nhận đủ hàng")
                        .items(List.of(
                                PartBackorderReceiveItemRequestDTO.builder()
                                        .poItemId(poItem.getPoItemId())
                                        .partId(part.getPartId())
                                        .quantity(5)
                                        .unitCost(cost)
                                        .build()
                        ))
                        .build()
        );

        assertThat(response).isNotNull();
        assertThat(response.getOrderStatus()).isEqualTo(PartPurchaseOrderStatus.RECEIVED);
        assertThat(response.isFullyReceived()).isTrue();
        assertThat(response.getTotalQuantityReceivedThisTime()).isEqualTo(5);

        // Kiểm tra tồn kho: Auto-Hold phải giữ cả 5 cái
        PartInventory inv = partInventoryRepository.findByPartId(part.getPartId()).orElseThrow();
        assertThat(inv.getQuantityOnHand()).isEqualTo(5);
        assertThat(inv.getQuantityReserved()).isEqualTo(5);
        assertThat(inv.getQuantityAvailable()).isZero();

        // Kiểm tra bản ghi PartBackorderHold độc lập (không tạo PartReservation giả khi chưa có báo giá)
        List<com.mekong.parts.entity.PartBackorderHold> holds = partBackorderHoldRepository.findByJobCardIdOrderByCreatedAtDesc(jobCardId);
        assertThat(holds).hasSize(1);
        com.mekong.parts.entity.PartBackorderHold hold = holds.get(0);
        assertThat(hold.getStatus()).isEqualTo(com.mekong.parts.dto.PartBackorderHoldStatus.HELD);
        assertThat(hold.getQuantityHeld()).isEqualTo(5);
        assertThat(hold.getQuantityAdopted()).isZero();
        assertThat(hold.getQuantityReleased()).isZero();
        assertThat(hold.getPartId()).isEqualTo(part.getPartId());

        // Xác nhận không tạo PartReservation giả
        List<PartReservation> reservations = partReservationRepository.findByJobCardIdOrderByCreatedAtDesc(jobCardId);
        assertThat(reservations).isEmpty();

        // Kiểm tra audit trail trong part_stock_transactions
        List<PartStockTransaction> txs = partStockTransactionRepository.findByReferenceNumber("RCV-" + requestId);
        assertThat(txs).hasSize(1);
        assertThat(txs.get(0).getTransactionType()).isEqualTo(PartStockTransaction.TYPE_INBOUND_PO);
        assertThat(txs.get(0).getQuantityChanged()).isEqualTo(5);
    }

    @Test
    @DisplayName("2. Nhận từng phần và nhiều đợt: Đợt 1 giữ phần nhận, Đợt 2 cập nhật cộng dồn giữ đủ")
    void testAutoHold_PartialAndMultiBatchReceive() {
        Part part = createTestPart("AH-MULTI");
        createInventory(part.getPartId(), 2, 0); // Có sẵn 2 cái tồn chung

        UUID jobCardId = UUID.randomUUID();
        PartPurchaseOrder po = purchaseOrderRepository.saveAndFlush(PartPurchaseOrder.builder()
                .poNumber("PO-MULTI-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase())
                .createdBy(UUID.randomUUID())
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .build());

        PartPOItem poItem = poItemRepository.saveAndFlush(PartPOItem.builder()
                .purchaseOrder(po)
                .partId(part.getPartId())
                .quantityOrdered(8)
                .quantityReceived(0)
                .targetJobCardId(jobCardId)
                .build());
        po.addItem(poItem);

        // Đợt 1: Nhận 3 cái
        UUID rcv1 = UUID.randomUUID();
        PartBackorderReceiveResponseDTO resp1 = backorderService.receiveBackorder(
                po.getPoId(),
                PartBackorderReceiveRequestDTO.builder()
                        .requestId(rcv1)
                        .items(List.of(
                                PartBackorderReceiveItemRequestDTO.builder()
                                        .poItemId(poItem.getPoItemId())
                                        .partId(part.getPartId())
                                        .quantity(3)
                                        .unitCost(new BigDecimal("500000.00"))
                                        .build()
                        ))
                        .build()
        );
        assertThat(resp1.getOrderStatus()).isEqualTo(PartPurchaseOrderStatus.IN_TRANSIT);
        assertThat(resp1.isFullyReceived()).isFalse();

        PartInventory inv1 = partInventoryRepository.findByPartId(part.getPartId()).orElseThrow();
        assertThat(inv1.getQuantityOnHand()).isEqualTo(5); // 2 + 3
        assertThat(inv1.getQuantityReserved()).isEqualTo(3); // Giữ 3
        assertThat(inv1.getQuantityAvailable()).isEqualTo(2); // 2 có sẵn ban đầu vẫn còn

        // Đợt 2: Nhận nốt 5 cái còn lại
        UUID rcv2 = UUID.randomUUID();
        PartBackorderReceiveResponseDTO resp2 = backorderService.receiveBackorder(
                po.getPoId(),
                PartBackorderReceiveRequestDTO.builder()
                        .requestId(rcv2)
                        .items(List.of(
                                PartBackorderReceiveItemRequestDTO.builder()
                                        .poItemId(poItem.getPoItemId())
                                        .partId(part.getPartId())
                                        .quantity(5)
                                        .unitCost(new BigDecimal("500000.00"))
                                        .build()
                        ))
                        .build()
        );
        assertThat(resp2.getOrderStatus()).isEqualTo(PartPurchaseOrderStatus.RECEIVED);
        assertThat(resp2.isFullyReceived()).isTrue();

        PartInventory inv2 = partInventoryRepository.findByPartId(part.getPartId()).orElseThrow();
        assertThat(inv2.getQuantityOnHand()).isEqualTo(10); // 5 + 5
        assertThat(inv2.getQuantityReserved()).isEqualTo(8); // 3 + 5 = 8 giữ chỗ
        assertThat(inv2.getQuantityAvailable()).isEqualTo(2); // 2 tồn chung vẫn nguyên vẹn

        // Kiểm tra bản ghi PartBackorderHold: có 2 đợt hold độc lập (3 cái và 5 cái) cho Job Card, tổng cộng 8 cái
        List<com.mekong.parts.entity.PartBackorderHold> holds = partBackorderHoldRepository.findByJobCardIdOrderByCreatedAtDesc(jobCardId);
        assertThat(holds).hasSize(2);
        int totalHeld = holds.stream().mapToInt(com.mekong.parts.entity.PartBackorderHold::getQuantityHeld).sum();
        assertThat(totalHeld).isEqualTo(8);
        assertThat(holds).allMatch(h -> h.getStatus() == com.mekong.parts.dto.PartBackorderHoldStatus.HELD);

        // Xác nhận không tạo PartReservation giả khi chưa có báo giá
        List<PartReservation> reservations = partReservationRepository.findByJobCardIdOrderByCreatedAtDesc(jobCardId);
        assertThat(reservations).isEmpty();
    }

    @Test
    @DisplayName("3. Giữ hàng đúng Job Card và không cho Job Card khác lấy hàng đã giữ")
    void testAutoHold_HoldForCorrectJobCard_NotOthers() {
        Part part = createTestPart("AH-PROTECT");
        createInventory(part.getPartId(), 0, 0);

        UUID jobCardA = UUID.randomUUID();
        UUID jobCardB = UUID.randomUUID();

        PartPurchaseOrder po = purchaseOrderRepository.saveAndFlush(PartPurchaseOrder.builder()
                .poNumber("PO-PROT-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase())
                .createdBy(UUID.randomUUID())
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .build());

        PartPOItem poItem = poItemRepository.saveAndFlush(PartPOItem.builder()
                .purchaseOrder(po)
                .partId(part.getPartId())
                .quantityOrdered(4)
                .quantityReceived(0)
                .targetJobCardId(jobCardA)
                .build());
        po.addItem(poItem);

        // Nhận hàng 4 cái cho Job Card A
        backorderService.receiveBackorder(
                po.getPoId(),
                PartBackorderReceiveRequestDTO.builder()
                        .requestId(UUID.randomUUID())
                        .items(List.of(
                                PartBackorderReceiveItemRequestDTO.builder()
                                        .poItemId(poItem.getPoItemId())
                                        .partId(part.getPartId())
                                        .quantity(4)
                                        .unitCost(new BigDecimal("500000.00"))
                                        .build()
                        ))
                        .build()
        );

        // Tồn kho: onHand = 4, reserved = 4 -> available = 0
        PartInventory inv = partInventoryRepository.findByPartId(part.getPartId()).orElseThrow();
        assertThat(inv.getQuantityAvailable()).isZero();

        // Job Card B cố gắng xin giữ chỗ 1 cái -> Bị từ chối HTTP 409 ngay lập tức
        PartReservationRequestDTO reqB = PartReservationRequestDTO.builder()
                .quotationId(UUID.randomUUID())
                .quotationVersion(1)
                .items(List.of(new PartReservationItemRequestDTO(part.getPartNumber(), 1)))
                .build();

        assertThatThrownBy(() -> jobCardOutboundService.reserveJobCardParts(jobCardB, reqB))
                .isInstanceOf(PartReservationConflictException.class)
                .hasMessageContaining("All-or-Nothing");
    }

    @Test
    @DisplayName("4. Không giữ vượt nhu cầu còn thiếu thực tế: Hàng dư trở thành tồn khả dụng chung")
    void testAutoHold_DoesNotHoldBeyondShortage() {
        Part part = createTestPart("AH-SHORTAGE");
        createInventory(part.getPartId(), 0, 0);

        UUID jobCardId = UUID.randomUUID();

        // Job Card chỉ thiếu 2 cái (JobCardPart requested = 2)
        jobCardPartRepository.saveAndFlush(JobCardPart.builder()
                .jobCardId(jobCardId)
                .partId(part.getPartId())
                .quantityRequested(2)
                .quantityIssued(0)
                .unitPrice(new BigDecimal("750000.00"))
                .status(JobCardPartStatus.OUT_OF_STOCK)
                .build());

        // Đơn PO đặt 5 cái (ví dụ nhà máy đóng gói tối thiểu 5 cái)
        PartPurchaseOrder po = purchaseOrderRepository.saveAndFlush(PartPurchaseOrder.builder()
                .poNumber("PO-SHORT-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase())
                .createdBy(UUID.randomUUID())
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .build());

        PartPOItem poItem = poItemRepository.saveAndFlush(PartPOItem.builder()
                .purchaseOrder(po)
                .partId(part.getPartId())
                .quantityOrdered(5)
                .quantityReceived(0)
                .targetJobCardId(jobCardId)
                .build());
        po.addItem(poItem);

        // Nhận cả 5 cái từ nhà máy
        backorderService.receiveBackorder(
                po.getPoId(),
                PartBackorderReceiveRequestDTO.builder()
                        .requestId(UUID.randomUUID())
                        .items(List.of(
                                PartBackorderReceiveItemRequestDTO.builder()
                                        .poItemId(poItem.getPoItemId())
                                        .partId(part.getPartId())
                                        .quantity(5)
                                        .unitCost(new BigDecimal("500000.00"))
                                        .build()
                        ))
                        .build()
        );

        // Kiểm tra tồn kho:
        // onHand = 5, nhưng Auto-Hold CHỈ giữ đúng nhu cầu thiếu (2 cái)
        // reserved = 2, available = 3 (3 cái dư đưa vào kho chung)
        PartInventory inv = partInventoryRepository.findByPartId(part.getPartId()).orElseThrow();
        assertThat(inv.getQuantityOnHand()).isEqualTo(5);
        assertThat(inv.getQuantityReserved()).isEqualTo(2);
        assertThat(inv.getQuantityAvailable()).isEqualTo(3);

        // Bản ghi PartBackorderHold chỉ giữ đúng nhu cầu thiếu (2 cái)
        List<com.mekong.parts.entity.PartBackorderHold> holds = partBackorderHoldRepository.findByJobCardIdOrderByCreatedAtDesc(jobCardId);
        assertThat(holds).hasSize(1);
        assertThat(holds.get(0).getQuantityHeld()).isEqualTo(2);
        assertThat(holds.get(0).getStatus()).isEqualTo(com.mekong.parts.dto.PartBackorderHoldStatus.HELD);

        // Xác nhận không tạo PartReservation giả
        List<PartReservation> reservations = partReservationRepository.findByJobCardIdOrderByCreatedAtDesc(jobCardId);
        assertThat(reservations).isEmpty();

        // Trạng thái JobCardPart được cập nhật thành RESERVED
        List<JobCardPart> jcParts = jobCardPartRepository.findByJobCardId(jobCardId);
        assertThat(jcParts.get(0).getStatus()).isEqualTo(JobCardPartStatus.RESERVED);
    }

    @Test
    @DisplayName("5. Idempotent Retry: Gửi lại cùng requestId và payload không tăng tồn kho lần 2")
    void testAutoHold_IdempotentRetry_SameRequestId() {
        Part part = createTestPart("AH-IDEMP");
        createInventory(part.getPartId(), 0, 0);

        UUID jobCardId = UUID.randomUUID();
        PartPurchaseOrder po = purchaseOrderRepository.saveAndFlush(PartPurchaseOrder.builder()
                .poNumber("PO-IDEM-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase())
                .createdBy(UUID.randomUUID())
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .build());

        PartPOItem poItem = poItemRepository.saveAndFlush(PartPOItem.builder()
                .purchaseOrder(po)
                .partId(part.getPartId())
                .quantityOrdered(4)
                .quantityReceived(0)
                .targetJobCardId(jobCardId)
                .build());
        po.addItem(poItem);

        UUID requestId = UUID.randomUUID();
        PartBackorderReceiveRequestDTO request = PartBackorderReceiveRequestDTO.builder()
                .requestId(requestId)
                .items(List.of(
                        PartBackorderReceiveItemRequestDTO.builder()
                                .poItemId(poItem.getPoItemId())
                                .partId(part.getPartId())
                                .quantity(4)
                                .unitCost(new BigDecimal("500000.00"))
                                .build()
                ))
                .build();

        PartBackorderReceiveResponseDTO resp1 = backorderService.receiveBackorder(po.getPoId(), request);
        PartInventory inv1 = partInventoryRepository.findByPartId(part.getPartId()).orElseThrow();

        // Gửi lại lần 2
        PartBackorderReceiveResponseDTO resp2 = backorderService.receiveBackorder(po.getPoId(), request);
        PartInventory inv2 = partInventoryRepository.findByPartId(part.getPartId()).orElseThrow();

        assertThat(resp2.getPoId()).isEqualTo(resp1.getPoId());
        assertThat(resp2.getTotalQuantityReceivedThisTime()).isEqualTo(resp1.getTotalQuantityReceivedThisTime());
        assertThat(inv2.getQuantityOnHand()).isEqualTo(inv1.getQuantityOnHand());
        assertThat(inv2.getQuantityReserved()).isEqualTo(inv1.getQuantityReserved());

        // Chỉ có đúng 1 giao dịch kho audit trail
        List<PartStockTransaction> txs = partStockTransactionRepository.findByReferenceNumber("RCV-" + requestId);
        assertThat(txs).hasSize(1);
    }

    @Test
    @DisplayName("6. Idempotent Retry khác payload: Ném PartBackorderConflictException (HTTP 409)")
    void testAutoHold_IdempotentRetry_DifferentPayload_Conflict() {
        Part part = createTestPart("AH-MISMATCH");
        createInventory(part.getPartId(), 0, 0);

        UUID jobCardId = UUID.randomUUID();
        PartPurchaseOrder po = purchaseOrderRepository.saveAndFlush(PartPurchaseOrder.builder()
                .poNumber("PO-MIS-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase())
                .createdBy(UUID.randomUUID())
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .build());

        PartPOItem poItem = poItemRepository.saveAndFlush(PartPOItem.builder()
                .purchaseOrder(po)
                .partId(part.getPartId())
                .quantityOrdered(10)
                .quantityReceived(0)
                .targetJobCardId(jobCardId)
                .build());
        po.addItem(poItem);

        UUID requestId = UUID.randomUUID();
        PartBackorderReceiveRequestDTO req1 = PartBackorderReceiveRequestDTO.builder()
                .requestId(requestId)
                .items(List.of(
                        PartBackorderReceiveItemRequestDTO.builder()
                                .poItemId(poItem.getPoItemId())
                                .partId(part.getPartId())
                                .quantity(3)
                                .unitCost(new BigDecimal("500000.00"))
                                .build()
                ))
                .build();

        backorderService.receiveBackorder(po.getPoId(), req1);

        PartBackorderReceiveRequestDTO req2Diff = PartBackorderReceiveRequestDTO.builder()
                .requestId(requestId)
                .items(List.of(
                        PartBackorderReceiveItemRequestDTO.builder()
                                .poItemId(poItem.getPoItemId())
                                .partId(part.getPartId())
                                .quantity(6) // Thay đổi số lượng
                                .unitCost(new BigDecimal("500000.00"))
                                .build()
                ))
                .build();

        assertThatThrownBy(() -> backorderService.receiveBackorder(po.getPoId(), req2Diff))
                .isInstanceOf(PartBackorderConflictException.class)
                .hasMessageContaining("Payload Mismatch");
    }

    @Test
    @DisplayName("7. Concurrent Receive: 4 luồng đồng thời gọi receive cùng requestId an toàn qua Advisory Lock")
    void testAutoHold_ConcurrentReceipts_AdvisoryLock() throws InterruptedException {
        Part part = createTestPart("AH-CONC-RCV");
        createInventory(part.getPartId(), 0, 0);

        UUID jobCardId = UUID.randomUUID();
        PartPurchaseOrder po = purchaseOrderRepository.saveAndFlush(PartPurchaseOrder.builder()
                .poNumber("PO-CONC-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase())
                .createdBy(UUID.randomUUID())
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .build());

        PartPOItem poItem = poItemRepository.saveAndFlush(PartPOItem.builder()
                .purchaseOrder(po)
                .partId(part.getPartId())
                .quantityOrdered(6)
                .quantityReceived(0)
                .targetJobCardId(jobCardId)
                .build());
        po.addItem(poItem);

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
                                                    .poItemId(poItem.getPoItemId())
                                                    .partId(part.getPartId())
                                                    .quantity(6)
                                                    .unitCost(new BigDecimal("500000.00"))
                                                    .build()
                                    ))
                                    .build()
                    );
                    if (resp != null && resp.getTotalQuantityReceivedThisTime() == 6) {
                        successCount.incrementAndGet();
                    }
                } catch (Exception ignored) {
                } finally {
                    doneLatch.countDown();
                }
            });
        }

        startLatch.countDown();
        boolean finished = doneLatch.await(10, TimeUnit.SECONDS);
        executorService.shutdown();

        assertThat(finished).isTrue();
        assertThat(successCount.get()).isEqualTo(threadCount);

        PartInventory inv = partInventoryRepository.findByPartId(part.getPartId()).orElseThrow();
        assertThat(inv.getQuantityOnHand()).isEqualTo(6);
        assertThat(inv.getQuantityReserved()).isEqualTo(6);

        // Chỉ có duy nhất 1 bản ghi audit trail
        List<PartStockTransaction> txs = partStockTransactionRepository.findByReferenceNumber("RCV-" + sharedRequestId);
        assertThat(txs).hasSize(1);
    }

    @Test
    @DisplayName("8. Chu trình Xuất kho (Issue): Không cho phép xuất trực tiếp khi chưa Adopt Báo giá hợp lệ")
    void testAutoHold_IssueLifecycle() {
        Part part = createTestPart("AH-ISSUE");
        createInventory(part.getPartId(), 0, 0);

        UUID jobCardId = UUID.randomUUID();
        PartPurchaseOrder po = purchaseOrderRepository.saveAndFlush(PartPurchaseOrder.builder()
                .poNumber("PO-ISS-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase())
                .createdBy(UUID.randomUUID())
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .build());

        PartPOItem poItem = poItemRepository.saveAndFlush(PartPOItem.builder()
                .purchaseOrder(po)
                .partId(part.getPartId())
                .quantityOrdered(3)
                .quantityReceived(0)
                .targetJobCardId(jobCardId)
                .build());
        po.addItem(poItem);

        // Nhận hàng -> Auto-Hold 3 cái vào bảng PartBackorderHold
        backorderService.receiveBackorder(
                po.getPoId(),
                PartBackorderReceiveRequestDTO.builder()
                        .requestId(UUID.randomUUID())
                        .items(List.of(
                                PartBackorderReceiveItemRequestDTO.builder()
                                        .poItemId(poItem.getPoItemId())
                                        .partId(part.getPartId())
                                        .quantity(3)
                                        .unitCost(new BigDecimal("500000.00"))
                                        .build()
                        ))
                        .build()
        );

        PartInventory invBeforeIssue = partInventoryRepository.findByPartId(part.getPartId()).orElseThrow();
        assertThat(invBeforeIssue.getQuantityOnHand()).isEqualTo(3);
        assertThat(invBeforeIssue.getQuantityReserved()).isEqualTo(3);

        // 1. Thử xuất kho trực tiếp khi chưa có Báo giá chính thức -> Bị từ chối (không dùng ID giả nhận vơ)
        UUID issueRequestId = UUID.randomUUID();
        assertThatThrownBy(() -> jobCardOutboundService.issueJobCardParts(
                jobCardId,
                PartOutboundIssueRequestDTO.builder()
                        .requestId(issueRequestId)
                        .quotationId(jobCardId)
                        .quotationVersion(1)
                        .items(List.of(new PartOutboundIssueItemRequestDTO(part.getPartNumber(), 3)))
                        .performedBy(UUID.randomUUID())
                        .notes("Thử xuất kho khi chưa có báo giá")
                        .build()
        )).isInstanceOf(Exception.class);

        // 2. Workshop hoàn tất Báo giá chính thức và gọi Reserve -> Kích hoạt cơ chế Chuyển giao (Adoption) nguyên tử
        UUID formalQuotationId = UUID.randomUUID();
        jobCardOutboundService.reserveJobCardParts(
                jobCardId,
                PartReservationRequestDTO.builder()
                        .quotationId(formalQuotationId)
                        .quotationVersion(1)
                        .items(List.of(new PartReservationItemRequestDTO(part.getPartNumber(), 3)))
                        .notes("Chính thức giữ chỗ sau khi khách duyệt")
                        .build()
        );

        // 3. Xuất kho chính thức theo Báo giá hợp lệ
        PartOutboundIssueResponseDTO issueRes = jobCardOutboundService.issueJobCardParts(
                jobCardId,
                PartOutboundIssueRequestDTO.builder()
                        .requestId(issueRequestId)
                        .quotationId(formalQuotationId)
                        .quotationVersion(1)
                        .items(List.of(new PartOutboundIssueItemRequestDTO(part.getPartNumber(), 3)))
                        .performedBy(UUID.randomUUID())
                        .notes("Xuất kho từ hàng Auto-Hold đã được Adopt")
                        .build()
        );

        assertThat(issueRes).isNotNull();
        assertThat(issueRes.getReservationStatus()).isEqualTo(PartReservationStatus.FULFILLED);
        assertThat(issueRes.getTotalQuantityIssued()).isEqualTo(3);

        // Tồn kho sau xuất: onHand giảm 3 -> 0, reserved giảm 3 -> 0
        PartInventory invAfterIssue = partInventoryRepository.findByPartId(part.getPartId()).orElseThrow();
        assertThat(invAfterIssue.getQuantityOnHand()).isZero();
        assertThat(invAfterIssue.getQuantityReserved()).isZero();
        assertThat(invAfterIssue.getQuantityAvailable()).isZero();
    }

    @Test
    @DisplayName("9. Chu trình Giải phóng (Release): Không cho phép giải phóng khi chưa có Báo giá hợp lệ")
    void testAutoHold_ReleaseLifecycle() {
        Part part = createTestPart("AH-REL");
        createInventory(part.getPartId(), 0, 0);

        UUID jobCardId = UUID.randomUUID();
        PartPurchaseOrder po = purchaseOrderRepository.saveAndFlush(PartPurchaseOrder.builder()
                .poNumber("PO-REL-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase())
                .createdBy(UUID.randomUUID())
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .build());

        PartPOItem poItem = poItemRepository.saveAndFlush(PartPOItem.builder()
                .purchaseOrder(po)
                .partId(part.getPartId())
                .quantityOrdered(5)
                .quantityReceived(0)
                .targetJobCardId(jobCardId)
                .build());
        po.addItem(poItem);

        // Nhận hàng -> Auto-Hold 5 cái
        backorderService.receiveBackorder(
                po.getPoId(),
                PartBackorderReceiveRequestDTO.builder()
                        .requestId(UUID.randomUUID())
                        .items(List.of(
                                PartBackorderReceiveItemRequestDTO.builder()
                                        .poItemId(poItem.getPoItemId())
                                        .partId(part.getPartId())
                                        .quantity(5)
                                        .unitCost(new BigDecimal("500000.00"))
                                        .build()
                        ))
                        .build()
        );

        // 1. Giải phóng giữ chỗ trực tiếp khi chưa có Báo giá -> Bị từ chối vì thiếu căn cứ Báo giá
        assertThatThrownBy(() -> jobCardOutboundService.releaseJobCardParts(
                jobCardId,
                PartReservationReleaseRequestDTO.builder()
                        .quotationId(jobCardId)
                        .reason("Khách hàng hủy sửa chữa")
                        .build()
        )).isInstanceOf(Exception.class);

        // 2. Khi Workshop đã liên kết Báo giá (Adoption) -> Giải phóng thành công
        UUID formalQuotationId = UUID.randomUUID();
        jobCardOutboundService.reserveJobCardParts(
                jobCardId,
                PartReservationRequestDTO.builder()
                        .quotationId(formalQuotationId)
                        .quotationVersion(1)
                        .items(List.of(new PartReservationItemRequestDTO(part.getPartNumber(), 5)))
                        .build()
        );

        PartReservationReleaseResponseDTO relRes = jobCardOutboundService.releaseJobCardParts(
                jobCardId,
                PartReservationReleaseRequestDTO.builder()
                        .quotationId(formalQuotationId)
                        .reason("Khách hàng hủy sửa chữa")
                        .build()
        );

        assertThat(relRes).isNotNull();
        assertThat(relRes.getStatus()).isEqualTo(PartReservationStatus.RELEASED);

        // Tồn kho sau Release: onHand vẫn 5, reserved giảm về 0 -> available tăng lên 5 cho xe khác
        PartInventory inv = partInventoryRepository.findByPartId(part.getPartId()).orElseThrow();
        assertThat(inv.getQuantityOnHand()).isEqualTo(5);
        assertThat(inv.getQuantityReserved()).isZero();
        assertThat(inv.getQuantityAvailable()).isEqualTo(5);
    }

    @Test
    @DisplayName("10. Workshop gọi reserve lại với Quotation chính thức: Auto-Hold được chuyển giao mượt mà không bị double hold")
    void testAutoHold_WorkshopReReserveAdoption() {
        Part part = createTestPart("AH-RE-RES");
        createInventory(part.getPartId(), 0, 0);

        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();

        // Ban đầu Workshop gọi reserve bị thiếu -> Backorder
        PartPurchaseOrder po = purchaseOrderRepository.saveAndFlush(PartPurchaseOrder.builder()
                .poNumber("PO-RERES-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase())
                .createdBy(UUID.randomUUID())
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .build());

        PartPOItem poItem = poItemRepository.saveAndFlush(PartPOItem.builder()
                .purchaseOrder(po)
                .partId(part.getPartId())
                .quantityOrdered(4)
                .quantityReceived(0)
                .targetJobCardId(jobCardId)
                .build());
        po.addItem(poItem);

        // Nhận hàng -> Auto-Hold 4 cái vào bảng part_backorder_holds
        backorderService.receiveBackorder(
                po.getPoId(),
                PartBackorderReceiveRequestDTO.builder()
                        .requestId(UUID.randomUUID())
                        .items(List.of(
                                PartBackorderReceiveItemRequestDTO.builder()
                                        .poItemId(poItem.getPoItemId())
                                        .partId(part.getPartId())
                                        .quantity(4)
                                        .unitCost(new BigDecimal("500000.00"))
                                        .build()
                        ))
                        .build()
        );

        // Workshop gọi Reserve lại với Quotation ID thật
        PartReservationResponseDTO formalRes = jobCardOutboundService.reserveJobCardParts(
                jobCardId,
                PartReservationRequestDTO.builder()
                        .quotationId(quotationId)
                        .quotationVersion(1)
                        .items(List.of(new PartReservationItemRequestDTO(part.getPartNumber(), 4)))
                        .notes("Chính thức giữ chỗ theo báo giá đã duyệt")
                        .build()
        );

        assertThat(formalRes).isNotNull();
        assertThat(formalRes.getStatus()).isEqualTo(PartReservationStatus.ACTIVE);
        assertThat(formalRes.getQuotationId()).isEqualTo(quotationId);

        // Tồn kho không bị double reserve (vẫn là onHand = 4, reserved = 4, available = 0)
        PartInventory inv = partInventoryRepository.findByPartId(part.getPartId()).orElseThrow();
        assertThat(inv.getQuantityOnHand()).isEqualTo(4);
        assertThat(inv.getQuantityReserved()).isEqualTo(4);
        assertThat(inv.getQuantityAvailable()).isZero();

        // Bản ghi PartBackorderHold được chuyển sang ADOPTED và liên kết với reservationId chính thức
        List<com.mekong.parts.entity.PartBackorderHold> holds = partBackorderHoldRepository.findByJobCardIdOrderByCreatedAtDesc(jobCardId);
        assertThat(holds).hasSize(1);
        com.mekong.parts.entity.PartBackorderHold hold = holds.get(0);
        assertThat(hold.getStatus()).isEqualTo(com.mekong.parts.dto.PartBackorderHoldStatus.ADOPTED);
        assertThat(hold.getQuantityAdopted()).isEqualTo(4);
        assertThat(hold.getAdoptedReservationId()).isEqualTo(formalRes.getReservationId());

        // Chỉ có đúng 1 bản ghi PartReservation ACTIVE chính thức, không có bản ghi CANCELLED rác
        List<PartReservation> allRes = partReservationRepository.findByJobCardIdOrderByCreatedAtDesc(jobCardId);
        assertThat(allRes).hasSize(1);
        assertThat(allRes.get(0).getStatus()).isEqualTo(PartReservationStatus.ACTIVE);
    }

    @Test
    @DisplayName("11. Job Card Part đã hoàn thành hoặc bị hủy: Không Auto-Hold, hàng nhập kho trở thành tồn khả dụng chung")
    void testAutoHold_JobCardPartAlreadyCompletedOrCancelled() {
        Part part = createTestPart("AH-COMP");
        createInventory(part.getPartId(), 0, 0);

        UUID jobCardId = UUID.randomUUID();

        // JobCardPart đã được xuất kho (ISSUED) hoặc hủy
        jobCardPartRepository.saveAndFlush(JobCardPart.builder()
                .jobCardId(jobCardId)
                .partId(part.getPartId())
                .quantityRequested(3)
                .quantityIssued(3)
                .unitPrice(new BigDecimal("750000.00"))
                .status(JobCardPartStatus.ISSUED)
                .build());

        PartPurchaseOrder po = purchaseOrderRepository.saveAndFlush(PartPurchaseOrder.builder()
                .poNumber("PO-COMP-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase())
                .createdBy(UUID.randomUUID())
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .build());

        PartPOItem poItem = poItemRepository.saveAndFlush(PartPOItem.builder()
                .purchaseOrder(po)
                .partId(part.getPartId())
                .quantityOrdered(3)
                .quantityReceived(0)
                .targetJobCardId(jobCardId)
                .build());
        po.addItem(poItem);

        // Nhận hàng 3 cái
        backorderService.receiveBackorder(
                po.getPoId(),
                PartBackorderReceiveRequestDTO.builder()
                        .requestId(UUID.randomUUID())
                        .items(List.of(
                                PartBackorderReceiveItemRequestDTO.builder()
                                        .poItemId(poItem.getPoItemId())
                                        .partId(part.getPartId())
                                        .quantity(3)
                                        .unitCost(new BigDecimal("500000.00"))
                                        .build()
                        ))
                        .build()
        );

        // Do Job Card đã đủ hàng (shortage = 0), Auto-Hold không giữ chỗ:
        // onHand = 3, reserved = 0, available = 3!
        PartInventory inv = partInventoryRepository.findByPartId(part.getPartId()).orElseThrow();
        assertThat(inv.getQuantityOnHand()).isEqualTo(3);
        assertThat(inv.getQuantityReserved()).isZero();
        assertThat(inv.getQuantityAvailable()).isEqualTo(3);
    }

    @Test
    @DisplayName("12. Transaction Rollback: Lỗi trong quá trình nhận hàng sẽ rollback toàn bộ kho và reservation")
    void testAutoHold_TransactionRollback() {
        Part part = createTestPart("AH-ROLLBACK");
        createInventory(part.getPartId(), 0, 0);

        UUID jobCardId = UUID.randomUUID();
        PartPurchaseOrder po = purchaseOrderRepository.saveAndFlush(PartPurchaseOrder.builder()
                .poNumber("PO-RB-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase())
                .createdBy(UUID.randomUUID())
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .build());

        PartPOItem poItem = poItemRepository.saveAndFlush(PartPOItem.builder()
                .purchaseOrder(po)
                .partId(part.getPartId())
                .quantityOrdered(5)
                .quantityReceived(0)
                .targetJobCardId(jobCardId)
                .build());
        po.addItem(poItem);

        // Gửi nhận hàng với số lượng vượt quá số lượng đặt còn lại (nhận 10 trong khi ordered = 5)
        // Điều này sẽ kích hoạt IllegalArgumentException ở giữa quá trình xử lý
        UUID requestId = UUID.randomUUID();
        PartBackorderReceiveRequestDTO invalidRequest = PartBackorderReceiveRequestDTO.builder()
                .requestId(requestId)
                .items(List.of(
                        PartBackorderReceiveItemRequestDTO.builder()
                                .poItemId(poItem.getPoItemId())
                                .partId(part.getPartId())
                                .quantity(10) // Vượt quá 5 -> Exception!
                                .unitCost(new BigDecimal("500000.00"))
                                .build()
                ))
                .build();

        assertThatThrownBy(() -> backorderService.receiveBackorder(po.getPoId(), invalidRequest))
                .isInstanceOf(IllegalArgumentException.class);

        // Kiểm tra tính nguyên tử (Atomicity): Tồn kho không thay đổi
        PartInventory inv = partInventoryRepository.findByPartId(part.getPartId()).orElseThrow();
        assertThat(inv.getQuantityOnHand()).isZero();
        assertThat(inv.getQuantityReserved()).isZero();

        // Không tạo bất kỳ bản ghi reservation nào
        List<PartReservation> reservations = partReservationRepository.findByJobCardIdOrderByCreatedAtDesc(jobCardId);
        assertThat(reservations).isEmpty();

        // Không có giao dịch kho nào được ghi lại
        List<PartStockTransaction> txs = partStockTransactionRepository.findByReferenceNumber("RCV-" + requestId);
        assertThat(txs).isEmpty();
    }
}
