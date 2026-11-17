package com.mekong.parts.service;

import com.mekong.parts.PartsServiceApplication;
import com.mekong.parts.common.exception.PartReservationConflictException;
import com.mekong.parts.dto.PartReservationItemRequestDTO;
import com.mekong.parts.dto.PartReservationReleaseRequestDTO;
import com.mekong.parts.dto.PartReservationRequestDTO;
import com.mekong.parts.dto.PartReservationResponseDTO;
import com.mekong.parts.dto.PartReservationStatus;
import com.mekong.parts.dto.outbound.PartOutboundIssueItemRequestDTO;
import com.mekong.parts.dto.outbound.PartOutboundIssueRequestDTO;
import com.mekong.parts.dto.outbound.PartOutboundIssueResponseDTO;
import com.mekong.parts.entity.Part;
import com.mekong.parts.entity.PartInventory;
import com.mekong.parts.entity.PartOutboundIssue;
import com.mekong.parts.entity.PartReservation;
import com.mekong.parts.entity.PartReservationItem;
import com.mekong.parts.entity.PartStockTransaction;
import com.mekong.parts.repository.PartInventoryRepository;
import com.mekong.parts.repository.PartOutboundIssueItemRepository;
import com.mekong.parts.repository.PartOutboundIssueRepository;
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
@DisplayName("Integration Test: Nghiệp vụ Xuất Kho Thực Tế (Physical Stock Outbound) trên PostgreSQL 17 Thật")
class PartOutboundIssueIT {

    @Autowired
    private JobCardOutboundService jobCardOutboundService;

    @Autowired
    private PartRepository partRepository;

    @Autowired
    private PartInventoryRepository partInventoryRepository;

    @Autowired
    private PartReservationRepository partReservationRepository;

    @Autowired
    private PartReservationItemRepository partReservationItemRepository;

    @Autowired
    private PartStockTransactionRepository partStockTransactionRepository;

    @Autowired
    private PartOutboundIssueRepository partOutboundIssueRepository;

    @Autowired
    private PartOutboundIssueItemRepository partOutboundIssueItemRepository;

    private Part createTestPart(String prefix) {
        String uniqueCode = prefix + "-" + UUID.randomUUID().toString().substring(0, 8);
        return partRepository.saveAndFlush(Part.builder()
                .partNumber(uniqueCode)
                .partName("[IT Issue] " + uniqueCode)
                .unit("Cái")
                .unitCost(BigDecimal.valueOf(100000.00))
                .retailPrice(BigDecimal.valueOf(150000.00))
                .warrantyMonths((short) 12)
                .minSafetyStock(5)
                .build());
    }

    private PartInventory createTestInventory(UUID partId, int onHand, int reserved) {
        return partInventoryRepository.saveAndFlush(PartInventory.builder()
                .partId(partId)
                .warehouseLocation("KHO-TEST-" + UUID.randomUUID().toString().substring(0, 4))
                .quantityOnHand(onHand)
                .quantityReserved(reserved)
                .build());
    }

    @Test
    @DisplayName("IT-ISSUE-01: Xuất kho thực tế toàn bộ thành công -> chuyển sang FULFILLED, trừ kho vật lý & giữ chỗ, ghi audit trail")
    void testIssue_Full_Success() {
        Part p1 = createTestPart("PT-FULL-A");
        Part p2 = createTestPart("PT-FULL-B");
        createTestInventory(p1.getPartId(), 20, 0);
        createTestInventory(p2.getPartId(), 30, 0);

        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();

        // 1. Giữ chỗ trước (Reserve)
        PartReservationResponseDTO res = jobCardOutboundService.reserveJobCardParts(jobCardId,
                PartReservationRequestDTO.builder()
                        .quotationId(quotationId)
                        .quotationVersion(1)
                        .items(List.of(
                                new PartReservationItemRequestDTO(p1.getPartNumber(), 5),
                                new PartReservationItemRequestDTO(p2.getPartNumber(), 10)
                        ))
                        .build());

        assertThat(res.getStatus()).isEqualTo(PartReservationStatus.ACTIVE);

        // 2. Xuất kho thực tế toàn bộ
        UUID requestId = UUID.randomUUID();
        PartOutboundIssueResponseDTO issueRes = jobCardOutboundService.issueJobCardParts(jobCardId,
                PartOutboundIssueRequestDTO.builder()
                        .requestId(requestId)
                        .quotationId(quotationId)
                        .quotationVersion(1)
                        .items(List.of(
                                new PartOutboundIssueItemRequestDTO(p1.getPartNumber(), 5),
                                new PartOutboundIssueItemRequestDTO(p2.getPartNumber(), 10)
                        ))
                        .notes("Xuất toàn bộ vật tư cho kỹ thuật viên")
                        .performedBy(UUID.randomUUID())
                        .build());

        assertThat(issueRes).isNotNull();
        assertThat(issueRes.getReservationStatus()).isEqualTo(PartReservationStatus.FULFILLED);
        assertThat(issueRes.getTotalQuantityIssued()).isEqualTo(15);

        // 3. Kiểm tra DB tồn kho sau khi xuất
        PartInventory inv1 = partInventoryRepository.findByPartId(p1.getPartId()).orElseThrow();
        assertThat(inv1.getQuantityOnHand()).isEqualTo(15);     // 20 - 5
        assertThat(inv1.getQuantityReserved()).isEqualTo(0);     // 5 - 5
        assertThat(inv1.getQuantityAvailable()).isEqualTo(15);   // 15 - 0

        PartInventory inv2 = partInventoryRepository.findByPartId(p2.getPartId()).orElseThrow();
        assertThat(inv2.getQuantityOnHand()).isEqualTo(20);     // 30 - 10
        assertThat(inv2.getQuantityReserved()).isEqualTo(0);     // 10 - 10
        assertThat(inv2.getQuantityAvailable()).isEqualTo(20);

        // 4. Kiểm tra audit trail trong part_stock_transactions
        List<PartStockTransaction> txList1 = partStockTransactionRepository.findByPartIdOrderByCreatedAtDesc(p1.getPartId());
        assertThat(txList1).isNotEmpty();
        PartStockTransaction tx1 = txList1.get(0);
        assertThat(tx1.getTransactionType()).isEqualTo(PartStockTransaction.TYPE_OUTBOUND_WORKSHOP);
        assertThat(tx1.getQuantityChanged()).isEqualTo(-5);
        assertThat(tx1.getBalanceQuantity()).isEqualTo(15);
        assertThat(tx1.getReferenceNumber()).isEqualTo("ISSUE-" + requestId);

        // 5. Kiểm tra bảng part_outbound_issues
        PartOutboundIssue issueEntity = partOutboundIssueRepository.findByRequestId(requestId).orElseThrow();
        assertThat(issueEntity.getTotalQuantityIssued()).isEqualTo(15);
        List<com.mekong.parts.entity.PartOutboundIssueItem> issueItems =
                partOutboundIssueItemRepository.findByIssueIssueId(issueEntity.getIssueId());
        assertThat(issueItems).hasSize(2);
    }

    @Test
    @DisplayName("IT-ISSUE-02: Xuất một phần (Partial Issue) -> giữ nguyên ACTIVE, còn lại quantityRemaining")
    void testIssue_Partial_Success_StatusRemainsActive() {
        Part p = createTestPart("PT-PARTIAL");
        createTestInventory(p.getPartId(), 20, 0);

        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();

        // Giữ 6 cái
        jobCardOutboundService.reserveJobCardParts(jobCardId,
                PartReservationRequestDTO.builder()
                        .quotationId(quotationId)
                        .quotationVersion(1)
                        .items(List.of(new PartReservationItemRequestDTO(p.getPartNumber(), 6)))
                        .build());

        // Xuất đợt 1: 2 cái
        UUID reqId1 = UUID.randomUUID();
        PartOutboundIssueResponseDTO issueRes1 = jobCardOutboundService.issueJobCardParts(jobCardId,
                PartOutboundIssueRequestDTO.builder()
                        .requestId(reqId1)
                        .quotationId(quotationId)
                        .quotationVersion(1)
                        .items(List.of(new PartOutboundIssueItemRequestDTO(p.getPartNumber(), 2)))
                        .build());

        assertThat(issueRes1.getReservationStatus()).isEqualTo(PartReservationStatus.ACTIVE);
        assertThat(issueRes1.getItems().get(0).getTotalQuantityIssued()).isEqualTo(2);
        assertThat(issueRes1.getItems().get(0).getQuantityRemaining()).isEqualTo(4);

        PartInventory invAfter1 = partInventoryRepository.findByPartId(p.getPartId()).orElseThrow();
        assertThat(invAfter1.getQuantityOnHand()).isEqualTo(18); // 20 - 2
        assertThat(invAfter1.getQuantityReserved()).isEqualTo(4); // 6 - 2

        // Xuất đợt 2: 4 cái còn lại
        UUID reqId2 = UUID.randomUUID();
        PartOutboundIssueResponseDTO issueRes2 = jobCardOutboundService.issueJobCardParts(jobCardId,
                PartOutboundIssueRequestDTO.builder()
                        .requestId(reqId2)
                        .quotationId(quotationId)
                        .quotationVersion(1)
                        .items(List.of(new PartOutboundIssueItemRequestDTO(p.getPartNumber(), 4)))
                        .build());

        assertThat(issueRes2.getReservationStatus()).isEqualTo(PartReservationStatus.FULFILLED);
        assertThat(issueRes2.getItems().get(0).getTotalQuantityIssued()).isEqualTo(6);
        assertThat(issueRes2.getItems().get(0).getQuantityRemaining()).isEqualTo(0);

        PartInventory invAfter2 = partInventoryRepository.findByPartId(p.getPartId()).orElseThrow();
        assertThat(invAfter2.getQuantityOnHand()).isEqualTo(14); // 18 - 4
        assertThat(invAfter2.getQuantityReserved()).isEqualTo(0); // 4 - 4
    }

    @Test
    @DisplayName("IT-ISSUE-03: Idempotency Retry cùng requestId & cùng payload -> trả về kết quả cũ 200 OK, không trừ kho lần hai")
    void testIssue_Idempotency_SameRequestId_ReplayWithoutDoubleDeduction() {
        Part p = createTestPart("PT-IDEM");
        createTestInventory(p.getPartId(), 20, 0);

        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        UUID requestId = UUID.randomUUID();

        jobCardOutboundService.reserveJobCardParts(jobCardId,
                PartReservationRequestDTO.builder()
                        .quotationId(quotationId)
                        .quotationVersion(1)
                        .items(List.of(new PartReservationItemRequestDTO(p.getPartNumber(), 4)))
                        .build());

        PartOutboundIssueRequestDTO req = PartOutboundIssueRequestDTO.builder()
                .requestId(requestId)
                .quotationId(quotationId)
                .quotationVersion(1)
                .items(List.of(new PartOutboundIssueItemRequestDTO(p.getPartNumber(), 4)))
                .build();

        // Gọi lần 1
        PartOutboundIssueResponseDTO res1 = jobCardOutboundService.issueJobCardParts(jobCardId, req);
        assertThat(res1.getIssueId()).isNotNull();

        // Kiểm tra tồn kho sau lần 1
        PartInventory inv1 = partInventoryRepository.findByPartId(p.getPartId()).orElseThrow();
        assertThat(inv1.getQuantityOnHand()).isEqualTo(16);

        int txCount1 = partStockTransactionRepository.findByPartIdOrderByCreatedAtDesc(p.getPartId()).size();

        // Gọi lần 2: cùng requestId, cùng payload
        PartOutboundIssueResponseDTO res2 = jobCardOutboundService.issueJobCardParts(jobCardId, req);
        assertThat(res2.getIssueId()).isEqualTo(res1.getIssueId());

        // Kiểm tra tồn kho KHÔNG bị trừ thêm
        PartInventory inv2 = partInventoryRepository.findByPartId(p.getPartId()).orElseThrow();
        assertThat(inv2.getQuantityOnHand()).isEqualTo(16);

        int txCount2 = partStockTransactionRepository.findByPartIdOrderByCreatedAtDesc(p.getPartId()).size();
        assertThat(txCount2).isEqualTo(txCount1); // Không ghi thêm transaction trùng
    }

    @Test
    @DisplayName("IT-ISSUE-04: Idempotency Payload Mismatch -> ném 409 Conflict")
    void testIssue_Idempotency_PayloadMismatch_ThrowsConflict() {
        Part p = createTestPart("PT-MISMATCH");
        createTestInventory(p.getPartId(), 20, 0);

        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        UUID requestId = UUID.randomUUID();

        jobCardOutboundService.reserveJobCardParts(jobCardId,
                PartReservationRequestDTO.builder()
                        .quotationId(quotationId)
                        .quotationVersion(1)
                        .items(List.of(new PartReservationItemRequestDTO(p.getPartNumber(), 5)))
                        .build());

        // Xuất lần 1 với quantity = 2
        jobCardOutboundService.issueJobCardParts(jobCardId,
                PartOutboundIssueRequestDTO.builder()
                        .requestId(requestId)
                        .quotationId(quotationId)
                        .quotationVersion(1)
                        .items(List.of(new PartOutboundIssueItemRequestDTO(p.getPartNumber(), 2)))
                        .build());

        // Gửi lại cùng requestId nhưng quantity = 3
        assertThatThrownBy(() -> jobCardOutboundService.issueJobCardParts(jobCardId,
                PartOutboundIssueRequestDTO.builder()
                        .requestId(requestId)
                        .quotationId(quotationId)
                        .quotationVersion(1)
                        .items(List.of(new PartOutboundIssueItemRequestDTO(p.getPartNumber(), 3)))
                        .build()))
                .isInstanceOf(PartReservationConflictException.class)
                .hasMessageContaining("Payload Mismatch");
    }

    @Test
    @DisplayName("IT-ISSUE-05: Xuất vượt quá số lượng giữ chỗ còn lại -> ném 409 Conflict")
    void testIssue_ExceedsRemainingReserved_ThrowsConflict() {
        Part p = createTestPart("PT-OVER");
        createTestInventory(p.getPartId(), 20, 0);

        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();

        jobCardOutboundService.reserveJobCardParts(jobCardId,
                PartReservationRequestDTO.builder()
                        .quotationId(quotationId)
                        .quotationVersion(1)
                        .items(List.of(new PartReservationItemRequestDTO(p.getPartNumber(), 3)))
                        .build());

        // Yêu cầu xuất 4 khi chỉ giữ 3
        assertThatThrownBy(() -> jobCardOutboundService.issueJobCardParts(jobCardId,
                PartOutboundIssueRequestDTO.builder()
                        .requestId(UUID.randomUUID())
                        .quotationId(quotationId)
                        .quotationVersion(1)
                        .items(List.of(new PartOutboundIssueItemRequestDTO(p.getPartNumber(), 4)))
                        .build()))
                .isInstanceOf(PartReservationConflictException.class)
                .hasMessageContaining("vượt quá số lượng giữ chỗ còn lại");
    }

    @Test
    @DisplayName("IT-ISSUE-06: Xuất kho khi reservation đã RELEASED -> ném 409 Conflict")
    void testIssue_NonActiveReservation_ThrowsConflict() {
        Part p = createTestPart("PT-RELEASED");
        createTestInventory(p.getPartId(), 20, 0);

        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();

        jobCardOutboundService.reserveJobCardParts(jobCardId,
                PartReservationRequestDTO.builder()
                        .quotationId(quotationId)
                        .quotationVersion(1)
                        .items(List.of(new PartReservationItemRequestDTO(p.getPartNumber(), 2)))
                        .build());

        // Giải phóng trước
        jobCardOutboundService.releaseJobCardParts(jobCardId,
                PartReservationReleaseRequestDTO.builder()
                        .quotationId(quotationId)
                        .quotationVersion(1)
                        .reason("CUSTOMER_CANCELLED")
                        .build());

        // Cố gắng xuất kho sau khi đã giải phóng
        assertThatThrownBy(() -> jobCardOutboundService.issueJobCardParts(jobCardId,
                PartOutboundIssueRequestDTO.builder()
                        .requestId(UUID.randomUUID())
                        .quotationId(quotationId)
                        .quotationVersion(1)
                        .items(List.of(new PartOutboundIssueItemRequestDTO(p.getPartNumber(), 1)))
                        .build()))
                .isInstanceOf(PartReservationConflictException.class)
                .hasMessageContaining("chỉ cho phép xuất từ trạng thái ACTIVE");
    }

    @Test
    @DisplayName("IT-ISSUE-07: Concurrency Test: 2 luồng đồng thời xuất kho an toàn, không race condition hay deadlock")
    void testIssue_Concurrency_SafeFromDeadlockAndOverIssue() throws InterruptedException {
        Part p = createTestPart("PT-CONCUR");
        createTestInventory(p.getPartId(), 20, 0);

        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();

        // Giữ chỗ 10 cái
        PartReservationResponseDTO reservation = jobCardOutboundService.reserveJobCardParts(jobCardId,
                PartReservationRequestDTO.builder()
                        .quotationId(quotationId)
                        .quotationVersion(1)
                        .items(List.of(new PartReservationItemRequestDTO(p.getPartNumber(), 10)))
                        .build());

        int threadCount = 2;
        ExecutorService executor = Executors.newFixedThreadPool(threadCount);
        CountDownLatch startLatch = new CountDownLatch(1);
        CountDownLatch endLatch = new CountDownLatch(threadCount);

        AtomicInteger successCount = new AtomicInteger(0);

        // Mỗi luồng xuất 5 cái
        for (int i = 0; i < threadCount; i++) {
            executor.submit(() -> {
                try {
                    startLatch.await();
                    jobCardOutboundService.issueJobCardParts(jobCardId,
                            PartOutboundIssueRequestDTO.builder()
                                    .requestId(UUID.randomUUID())
                                    .quotationId(quotationId)
                                    .quotationVersion(1)
                                    .items(List.of(new PartOutboundIssueItemRequestDTO(p.getPartNumber(), 5)))
                                    .build());
                    successCount.incrementAndGet();
                } catch (Exception ignored) {
                } finally {
                    endLatch.countDown();
                }
            });
        }

        startLatch.countDown();
        boolean finished = endLatch.await(10, TimeUnit.SECONDS);
        executor.shutdown();

        assertThat(finished).isTrue();
        assertThat(successCount.get()).isEqualTo(2);

        // Tồn kho cuối cùng: đã xuất 10 -> còn 10, reserved còn 0
        PartInventory inv = partInventoryRepository.findByPartId(p.getPartId()).orElseThrow();
        assertThat(inv.getQuantityOnHand()).isEqualTo(10);
        assertThat(inv.getQuantityReserved()).isEqualTo(0);

        // Reservation phải FULFILLED
        PartReservation res = partReservationRepository.findById(reservation.getReservationId()).orElseThrow();
        assertThat(res.getStatus()).isEqualTo(PartReservationStatus.FULFILLED);
    }

    @Test
    @DisplayName("IT-ISSUE-08: Concurrent Idempotency: 2 request cùng requestId chạy đồng thời -> cả 2 trả về 200 OK, kho chỉ trừ 1 lần")
    void testIssue_ConcurrentIdempotency_SameRequestId_ExecutedSimultaneously() throws InterruptedException {
        Part p = createTestPart("PT-IDEM-CONCUR");
        createTestInventory(p.getPartId(), 20, 0);

        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        UUID sharedRequestId = UUID.randomUUID();

        jobCardOutboundService.reserveJobCardParts(jobCardId,
                PartReservationRequestDTO.builder()
                        .quotationId(quotationId)
                        .quotationVersion(1)
                        .items(List.of(new PartReservationItemRequestDTO(p.getPartNumber(), 4)))
                        .build());

        int threadCount = 2;
        ExecutorService executor = Executors.newFixedThreadPool(threadCount);
        CountDownLatch startLatch = new CountDownLatch(1);
        CountDownLatch endLatch = new CountDownLatch(threadCount);

        java.util.List<PartOutboundIssueResponseDTO> responses = new java.util.concurrent.CopyOnWriteArrayList<>();
        java.util.List<Exception> errors = new java.util.concurrent.CopyOnWriteArrayList<>();

        for (int i = 0; i < threadCount; i++) {
            executor.submit(() -> {
                try {
                    startLatch.await();
                    PartOutboundIssueResponseDTO resp = jobCardOutboundService.issueJobCardParts(jobCardId,
                            PartOutboundIssueRequestDTO.builder()
                                    .requestId(sharedRequestId)
                                    .quotationId(quotationId)
                                    .quotationVersion(1)
                                    .items(List.of(new PartOutboundIssueItemRequestDTO(p.getPartNumber(), 4)))
                                    .build());
                    responses.add(resp);
                } catch (Exception ex) {
                    errors.add(ex);
                } finally {
                    endLatch.countDown();
                }
            });
        }

        startLatch.countDown();
        boolean finished = endLatch.await(10, TimeUnit.SECONDS);
        executor.shutdown();

        assertThat(finished).isTrue();
        assertThat(errors).isEmpty();
        assertThat(responses).hasSize(2);
        // Cả 2 luồng đều nhận cùng 1 issueId
        assertThat(responses.get(0).getIssueId()).isEqualTo(responses.get(1).getIssueId());

        // Tồn kho chỉ bị trừ duy nhất 1 lần (20 - 4 = 16)
        PartInventory inv = partInventoryRepository.findByPartId(p.getPartId()).orElseThrow();
        assertThat(inv.getQuantityOnHand()).isEqualTo(16);
        assertThat(inv.getQuantityReserved()).isEqualTo(0);

        // Chỉ có đúng 1 giao dịch kho trong audit trail
        List<PartStockTransaction> txList = partStockTransactionRepository.findByPartIdOrderByCreatedAtDesc(p.getPartId());
        assertThat(txList).hasSize(1);
    }

    @Test
    @DisplayName("IT-ISSUE-09: Deadlock Prevention giữa Issue và Release chạy đồng thời trên cùng Job Card")
    void testIssueAndRelease_Concurrency_NoDeadlock() throws InterruptedException {
        Part p1 = createTestPart("PT-DEADLOCK-1");
        Part p2 = createTestPart("PT-DEADLOCK-2");
        createTestInventory(p1.getPartId(), 20, 0);
        createTestInventory(p2.getPartId(), 20, 0);

        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();

        // Giữ 4 của p1 và 4 của p2
        jobCardOutboundService.reserveJobCardParts(jobCardId,
                PartReservationRequestDTO.builder()
                        .quotationId(quotationId)
                        .quotationVersion(1)
                        .items(List.of(
                                new PartReservationItemRequestDTO(p1.getPartNumber(), 4),
                                new PartReservationItemRequestDTO(p2.getPartNumber(), 4)
                        ))
                        .build());

        int threadCount = 2;
        ExecutorService executor = Executors.newFixedThreadPool(threadCount);
        CountDownLatch startLatch = new CountDownLatch(1);
        CountDownLatch endLatch = new CountDownLatch(threadCount);

        AtomicInteger issueSuccess = new AtomicInteger(0);
        AtomicInteger releaseSuccess = new AtomicInteger(0);
        java.util.List<Throwable> deadlockErrors = new java.util.concurrent.CopyOnWriteArrayList<>();

        // Luồng 1: Gọi Issue
        executor.submit(() -> {
            try {
                startLatch.await();
                jobCardOutboundService.issueJobCardParts(jobCardId,
                        PartOutboundIssueRequestDTO.builder()
                                .requestId(UUID.randomUUID())
                                .quotationId(quotationId)
                                .quotationVersion(1)
                                .items(List.of(
                                        new PartOutboundIssueItemRequestDTO(p1.getPartNumber(), 2),
                                        new PartOutboundIssueItemRequestDTO(p2.getPartNumber(), 2)
                                ))
                                .build());
                issueSuccess.incrementAndGet();
            } catch (Exception ex) {
                if (ex.getMessage() != null && ex.getMessage().toLowerCase().contains("deadlock")) {
                    deadlockErrors.add(ex);
                }
            } finally {
                endLatch.countDown();
            }
        });

        // Luồng 2: Gọi Release
        executor.submit(() -> {
            try {
                startLatch.await();
                jobCardOutboundService.releaseJobCardParts(jobCardId,
                        PartReservationReleaseRequestDTO.builder()
                                .quotationId(quotationId)
                                .quotationVersion(1)
                                .reason("CUSTOMER_CANCELLED")
                                .build());
                releaseSuccess.incrementAndGet();
            } catch (Exception ex) {
                if (ex.getMessage() != null && ex.getMessage().toLowerCase().contains("deadlock")) {
                    deadlockErrors.add(ex);
                }
            } finally {
                endLatch.countDown();
            }
        });

        startLatch.countDown();
        boolean finished = endLatch.await(10, TimeUnit.SECONDS);
        executor.shutdown();

        assertThat(finished).isTrue();
        // Khẳng định KHÔNG CÓ bất kỳ lỗi Deadlock nào từ PostgreSQL
        assertThat(deadlockErrors).isEmpty();

        // Ít nhất một trong 2 luồng phải thành công
        assertThat(issueSuccess.get() + releaseSuccess.get()).isGreaterThanOrEqualTo(1);
    }
}
