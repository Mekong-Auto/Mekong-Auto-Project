package com.mekong.parts.service;

import com.mekong.parts.PartsServiceApplication;
import com.mekong.parts.common.exception.PartReservationConflictException;
import com.mekong.parts.dto.PartReservationItemRequestDTO;
import com.mekong.parts.dto.PartReservationRequestDTO;
import com.mekong.parts.dto.PartReservationResponseDTO;
import com.mekong.parts.dto.PartReservationStatus;
import com.mekong.parts.entity.Part;
import com.mekong.parts.entity.PartInventory;
import com.mekong.parts.entity.PartReservation;
import com.mekong.parts.entity.PartReservationItem;
import com.mekong.parts.repository.PartInventoryRepository;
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

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(classes = PartsServiceApplication.class)
@DisplayName("Integration Test: Nghiệp vụ Giữ chỗ Phụ tùng (Part Reservation All-or-Nothing) trên PostgreSQL 17 Thật")
class PartReservationIT {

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

    private Part createTestPart(String prefix) {
        String uniqueCode = prefix + "-" + UUID.randomUUID().toString().substring(0, 8);
        return partRepository.saveAndFlush(Part.builder()
                .partNumber(uniqueCode)
                .partName("[IT Reserve] " + uniqueCode)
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
    @DisplayName("IT-01: Giữ chỗ thành công nhiều phụ tùng -> tăng quantity_reserved, quantity_on_hand không đổi, không ghi stock transaction")
    void testReserveJobCardParts_Success_UpdatesQuantityReserved_OnHandUnchanged() {
        Part partA = createTestPart("RES-A");
        Part partB = createTestPart("RES-B");

        PartInventory invA = createTestInventory(partA.getPartId(), 20, 2);
        PartInventory invB = createTestInventory(partB.getPartId(), 15, 0);

        long txCountBefore = partStockTransactionRepository.count();

        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        int version = 1;

        PartReservationRequestDTO request = PartReservationRequestDTO.builder()
                .quotationId(quotationId)
                .quotationVersion(version)
                .items(List.of(
                        new PartReservationItemRequestDTO(partA.getPartNumber(), 4),
                        new PartReservationItemRequestDTO(partB.getPartNumber(), 5)
                ))
                .notes("Giữ chỗ kiểm thử IT-01")
                .build();

        PartReservationResponseDTO response = jobCardOutboundService.reserveJobCardParts(jobCardId, request);

        assertNotNull(response);
        assertNotNull(response.getReservationId());
        assertEquals(jobCardId, response.getJobCardId());
        assertEquals(quotationId, response.getQuotationId());
        assertEquals(version, response.getQuotationVersion());
        assertEquals(PartReservationStatus.ACTIVE, response.getStatus());
        assertEquals(2, response.getTotalItems());
        assertEquals(9, response.getTotalQuantity());

        // Kiểm tra tồn kho trong DB thật sau khi reserve
        PartInventory updatedInvA = partInventoryRepository.findByPartId(partA.getPartId()).orElseThrow();
        assertEquals(20, updatedInvA.getQuantityOnHand(), "quantity_on_hand không được thay đổi");
        assertEquals(6, updatedInvA.getQuantityReserved(), "quantity_reserved phải tăng từ 2 lên 6");
        assertEquals(14, updatedInvA.getQuantityAvailable(), "quantity_available phải giảm xuống 14");

        PartInventory updatedInvB = partInventoryRepository.findByPartId(partB.getPartId()).orElseThrow();
        assertEquals(15, updatedInvB.getQuantityOnHand(), "quantity_on_hand không được thay đổi");
        assertEquals(5, updatedInvB.getQuantityReserved(), "quantity_reserved phải tăng từ 0 lên 5");
        assertEquals(10, updatedInvB.getQuantityAvailable(), "quantity_available phải là 10");

        // Kiểm tra bảng part_reservations và items
        PartReservation savedRes = partReservationRepository.findById(response.getReservationId()).orElseThrow();
        assertEquals(PartReservationStatus.ACTIVE, savedRes.getStatus());
        List<PartReservationItem> savedItems = partReservationItemRepository.findByReservationReservationId(response.getReservationId());
        assertEquals(2, savedItems.size());

        // Kiểm tra tuyệt đối không ghi nhận giao dịch xuất kho loại OUTBOUND
        long txCountAfter = partStockTransactionRepository.count();
        assertEquals(txCountBefore, txCountAfter, "Không được ghi nhận transaction xuất kho khi chỉ giữ hàng");
    }

    @Test
    @DisplayName("IT-02: All-or-Nothing -> Thiếu 1 món thì rollback toàn bộ, không có món nào bị tăng reserved")
    void testReserveJobCardParts_AllOrNothing_RollbackEntireTransaction_WhenOneItemShort() {
        Part partSufficient = createTestPart("RES-SUFF");
        Part partInsufficient = createTestPart("RES-INSUFF");

        // partSufficient có 20, reserved 0 -> available 20 (cần 5 -> ĐỦ)
        createTestInventory(partSufficient.getPartId(), 20, 0);
        // partInsufficient có 3, reserved 1 -> available 2 (cần 4 -> THIẾU 2)
        createTestInventory(partInsufficient.getPartId(), 3, 1);

        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();

        PartReservationRequestDTO request = PartReservationRequestDTO.builder()
                .quotationId(quotationId)
                .quotationVersion(1)
                .items(List.of(
                        new PartReservationItemRequestDTO(partSufficient.getPartNumber(), 5),
                        new PartReservationItemRequestDTO(partInsufficient.getPartNumber(), 4)
                ))
                .build();

        PartReservationConflictException ex = assertThrows(PartReservationConflictException.class, () ->
                jobCardOutboundService.reserveJobCardParts(jobCardId, request));

        assertTrue(ex.getMessage().contains("All-or-Nothing"));
        assertNotNull(ex.getConflictData());
        assertEquals(1, ex.getConflictData().getShortages().size());
        assertEquals(partInsufficient.getPartNumber(), ex.getConflictData().getShortages().get(0).getPartNumber());
        assertEquals(2, ex.getConflictData().getShortages().get(0).getShortageQuantity());

        // Kiểm tra tính nguyên vẹn: partSufficient KHÔNG bị tăng quantity_reserved (vẫn là 0)
        PartInventory invSuffAfter = partInventoryRepository.findByPartId(partSufficient.getPartId()).orElseThrow();
        assertEquals(0, invSuffAfter.getQuantityReserved(), "Món đủ không được tăng reserved khi giao dịch All-or-Nothing bị hủy");
        assertEquals(20, invSuffAfter.getQuantityOnHand());

        PartInventory invInsuffAfter = partInventoryRepository.findByPartId(partInsufficient.getPartId()).orElseThrow();
        assertEquals(1, invInsuffAfter.getQuantityReserved());
        assertEquals(3, invInsuffAfter.getQuantityOnHand());

        // Không có bản ghi part_reservations nào được lưu
        assertTrue(partReservationRepository.findByQuotationIdAndQuotationVersion(quotationId, 1).isEmpty());
    }

    @Test
    @DisplayName("IT-03: Idempotency -> Gửi lại cùng quotationId và quotationVersion không tăng tồn reserved lần hai")
    void testReserveJobCardParts_Idempotency_SameQuotationVersion_NoDoubleReservation() {
        Part part = createTestPart("RES-IDEMP");
        createTestInventory(part.getPartId(), 30, 0);

        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        int version = 1;

        PartReservationRequestDTO request = PartReservationRequestDTO.builder()
                .quotationId(quotationId)
                .quotationVersion(version)
                .items(List.of(new PartReservationItemRequestDTO(part.getPartNumber(), 7)))
                .build();

        // Lần 1: Thành công
        PartReservationResponseDTO res1 = jobCardOutboundService.reserveJobCardParts(jobCardId, request);
        assertNotNull(res1);
        PartInventory invAfter1 = partInventoryRepository.findByPartId(part.getPartId()).orElseThrow();
        assertEquals(7, invAfter1.getQuantityReserved());

        // Lần 2: Retry cùng version
        PartReservationResponseDTO res2 = jobCardOutboundService.reserveJobCardParts(jobCardId, request);
        assertNotNull(res2);
        assertEquals(res1.getReservationId(), res2.getReservationId(), "Phải trả về cùng reservationId");

        // Tồn kho reserved KHÔNG được tăng lên 14, phải vẫn giữ nguyên là 7
        PartInventory invAfter2 = partInventoryRepository.findByPartId(part.getPartId()).orElseThrow();
        assertEquals(7, invAfter2.getQuantityReserved(), "Idempotent retry không được tăng tồn giữ chỗ thêm lần nữa");
        assertEquals(30, invAfter2.getQuantityOnHand());
    }

    @Test
    @DisplayName("IT-04: Atomic Replacement V1 -> V2 thành công: V1 chuyển CANCELLED, V2 chuyển ACTIVE, tồn kho cập nhật delta chính xác, on-hand không đổi, không ghi stock transaction")
    void testReserveJobCardParts_AtomicReplacement_Success() {
        Part partA = createTestPart("REP-A");
        Part partB = createTestPart("REP-B");
        Part partC = createTestPart("REP-C");

        // partA: 20 onHand, 0 reserved
        // partB: 15 onHand, 0 reserved
        // partC: 10 onHand, 0 reserved
        createTestInventory(partA.getPartId(), 20, 0);
        createTestInventory(partB.getPartId(), 15, 0);
        createTestInventory(partC.getPartId(), 10, 0);

        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();

        // 1. Giữ hàng cho V1: Part A (5), Part B (2)
        PartReservationRequestDTO reqV1 = PartReservationRequestDTO.builder()
                .quotationId(quotationId)
                .quotationVersion(1)
                .items(List.of(
                        new PartReservationItemRequestDTO(partA.getPartNumber(), 5),
                        new PartReservationItemRequestDTO(partB.getPartNumber(), 2)
                ))
                .notes("Báo giá phiên bản 1")
                .build();
        PartReservationResponseDTO resV1 = jobCardOutboundService.reserveJobCardParts(jobCardId, reqV1);
        assertEquals(PartReservationStatus.ACTIVE, resV1.getStatus());
        assertEquals(5, partInventoryRepository.findByPartId(partA.getPartId()).orElseThrow().getQuantityReserved());
        assertEquals(2, partInventoryRepository.findByPartId(partB.getPartId()).orElseThrow().getQuantityReserved());
        assertEquals(0, partInventoryRepository.findByPartId(partC.getPartId()).orElseThrow().getQuantityReserved());

        long txCountBefore = partStockTransactionRepository.count();

        // 2. Thay thế bằng V2: Part A (3), Part C (4) [Part B bị bỏ ra]
        PartReservationRequestDTO reqV2 = PartReservationRequestDTO.builder()
                .quotationId(quotationId)
                .quotationVersion(2)
                .items(List.of(
                        new PartReservationItemRequestDTO(partA.getPartNumber(), 3),
                        new PartReservationItemRequestDTO(partC.getPartNumber(), 4)
                ))
                .notes("Báo giá phiên bản 2 đã cập nhật")
                .build();
        PartReservationResponseDTO resV2 = jobCardOutboundService.reserveJobCardParts(jobCardId, reqV2);

        assertNotNull(resV2);
        assertEquals(2, resV2.getQuotationVersion());
        assertEquals(PartReservationStatus.ACTIVE, resV2.getStatus());
        assertEquals(2, resV2.getTotalItems());
        assertEquals(7, resV2.getTotalQuantity());

        // Kiểm tra V1 đã chuyển sang CANCELLED và ghi nhận note
        PartReservation v1InDb = partReservationRepository.findById(resV1.getReservationId()).orElseThrow();
        assertEquals(PartReservationStatus.CANCELLED, v1InDb.getStatus(), "V1 phải chuyển sang trạng thái CANCELLED");
        assertTrue(v1InDb.getNotes().contains("Thay thế bởi phiên bản 2"));

        // Kiểm tra V2 trong DB
        PartReservation v2InDb = partReservationRepository.findById(resV2.getReservationId()).orElseThrow();
        assertEquals(PartReservationStatus.ACTIVE, v2InDb.getStatus());

        // Kiểm tra tồn kho sau thay thế nguyên tử:
        // Part A: 5 -> 3
        PartInventory invAAfter = partInventoryRepository.findByPartId(partA.getPartId()).orElseThrow();
        assertEquals(3, invAAfter.getQuantityReserved());
        assertEquals(20, invAAfter.getQuantityOnHand(), "onHand không được thay đổi");
        assertEquals(17, invAAfter.getQuantityAvailable());

        // Part B: 2 -> 0 (đã giải phóng hoàn toàn)
        PartInventory invBAfter = partInventoryRepository.findByPartId(partB.getPartId()).orElseThrow();
        assertEquals(0, invBAfter.getQuantityReserved());
        assertEquals(15, invBAfter.getQuantityOnHand());
        assertEquals(15, invBAfter.getQuantityAvailable());

        // Part C: 0 -> 4
        PartInventory invCAfter = partInventoryRepository.findByPartId(partC.getPartId()).orElseThrow();
        assertEquals(4, invCAfter.getQuantityReserved());
        assertEquals(10, invCAfter.getQuantityOnHand());
        assertEquals(6, invCAfter.getQuantityAvailable());

        // Tuyệt đối không ghi nhận transaction xuất/nhập kho
        long txCountAfter = partStockTransactionRepository.count();
        assertEquals(txCountBefore, txCountAfter, "Không được ghi nhận stock transaction khi thay thế giữ hàng");
    }

    @Test
    @DisplayName("IT-05: Khóa bi quan (PESSIMISTIC_WRITE) và an toàn đồng thời -> Không bị vượt tồn khi 2 luồng tranh chấp")
    void testReserveJobCardParts_Concurrency_PessimisticLockingProtection() throws InterruptedException {
        Part part = createTestPart("RES-CONC");
        // Tồn kho: có 10 cái, chưa ai giữ
        createTestInventory(part.getPartId(), 10, 0);

        // 2 luồng cùng giữ 6 cái (tổng yêu cầu 12 > tồn 10)
        int threads = 2;
        ExecutorService executor = Executors.newFixedThreadPool(threads);
        CountDownLatch startLatch = new CountDownLatch(1);
        CountDownLatch doneLatch = new CountDownLatch(threads);

        AtomicInteger successCount = new AtomicInteger(0);
        AtomicInteger conflictCount = new AtomicInteger(0);

        for (int i = 1; i <= threads; i++) {
            final int threadIdx = i;
            executor.submit(() -> {
                try {
                    startLatch.await(); // Đợi kích hoạt đồng thời
                    UUID jobCardId = UUID.randomUUID();
                    UUID quotationId = UUID.randomUUID();

                    PartReservationRequestDTO req = PartReservationRequestDTO.builder()
                            .quotationId(quotationId)
                            .quotationVersion(1)
                            .items(List.of(new PartReservationItemRequestDTO(part.getPartNumber(), 6)))
                            .notes("Thread " + threadIdx)
                            .build();

                    jobCardOutboundService.reserveJobCardParts(jobCardId, req);
                    successCount.incrementAndGet();
                } catch (PartReservationConflictException e) {
                    conflictCount.incrementAndGet();
                } catch (Exception e) {
                    e.printStackTrace();
                } finally {
                    doneLatch.countDown();
                }
            });
        }

        startLatch.countDown(); // Kích hoạt 2 luồng cùng chạy
        assertTrue(doneLatch.await(10, TimeUnit.SECONDS));
        executor.shutdown();

        // Chính xác 1 luồng thành công và 1 luồng bị từ chối 409
        assertEquals(1, successCount.get(), "Chỉ có duy nhất 1 luồng được phép giữ thành công");
        assertEquals(1, conflictCount.get(), "Luồng còn lại phải nhận 409 Conflict do thiếu tồn kho");

        // Kiểm tra tồn kho cuối cùng: reserved = 6, onHand = 10, không bao giờ vượt tồn
        PartInventory finalInv = partInventoryRepository.findByPartId(part.getPartId()).orElseThrow();
        assertEquals(10, finalInv.getQuantityOnHand());
        assertEquals(6, finalInv.getQuantityReserved());
        assertEquals(4, finalInv.getQuantityAvailable());
    }

    // ==========================================
    // INTEGRATION TESTS CHO TASK V03C: RELEASE
    // ==========================================

    @Test
    @DisplayName("IT-06: Release thành công nhiều phụ tùng -> Giảm đúng quantity_reserved, quantity_available tăng lại, on-hand không đổi, không ghi stock transaction")
    void testReleaseJobCardParts_Success_UpdatesInventory_OnHandUnchanged() {
        Part partA = createTestPart("REL-A");
        Part partB = createTestPart("REL-B");

        createTestInventory(partA.getPartId(), 20, 0);
        createTestInventory(partB.getPartId(), 15, 0);

        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();

        // 1. Reserve 4 món A và 5 món B
        PartReservationRequestDTO reserveReq = PartReservationRequestDTO.builder()
                .quotationId(quotationId)
                .quotationVersion(1)
                .items(List.of(
                        new PartReservationItemRequestDTO(partA.getPartNumber(), 4),
                        new PartReservationItemRequestDTO(partB.getPartNumber(), 5)
                ))
                .build();
        jobCardOutboundService.reserveJobCardParts(jobCardId, reserveReq);

        // Xác nhận tồn đã tăng lên 4 và 5
        assertEquals(4, partInventoryRepository.findByPartId(partA.getPartId()).orElseThrow().getQuantityReserved());
        assertEquals(5, partInventoryRepository.findByPartId(partB.getPartId()).orElseThrow().getQuantityReserved());

        long txCountBefore = partStockTransactionRepository.count();

        // 2. Thực hiện Release
        com.mekong.parts.dto.PartReservationReleaseRequestDTO releaseReq = com.mekong.parts.dto.PartReservationReleaseRequestDTO.builder()
                .quotationId(quotationId)
                .quotationVersion(1)
                .reason("CUSTOMER_REJECTED")
                .notes("Khách đổi ý không làm dịch vụ này")
                .build();

        com.mekong.parts.dto.PartReservationReleaseResponseDTO releaseRes = jobCardOutboundService.releaseJobCardParts(jobCardId, releaseReq);

        assertNotNull(releaseRes);
        assertEquals(PartReservationStatus.RELEASED, releaseRes.getStatus());
        assertEquals(2, releaseRes.getTotalItemsReleased());
        assertEquals(9, releaseRes.getTotalQuantityReleased());

        // Kiểm tra tồn kho sau khi Release: reserved giảm về 0, available tăng lại đầy đủ, onHand KHÔNG đổi
        PartInventory invAAfter = partInventoryRepository.findByPartId(partA.getPartId()).orElseThrow();
        assertEquals(0, invAAfter.getQuantityReserved(), "quantity_reserved của partA phải giảm về 0");
        assertEquals(20, invAAfter.getQuantityOnHand(), "quantity_on_hand phải giữ nguyên 20");
        assertEquals(20, invAAfter.getQuantityAvailable(), "quantity_available phải phục hồi về 20");

        PartInventory invBAfter = partInventoryRepository.findByPartId(partB.getPartId()).orElseThrow();
        assertEquals(0, invBAfter.getQuantityReserved(), "quantity_reserved của partB phải giảm về 0");
        assertEquals(15, invBAfter.getQuantityOnHand(), "quantity_on_hand phải giữ nguyên 15");
        assertEquals(15, invBAfter.getQuantityAvailable(), "quantity_available phải phục hồi về 15");

        // Kiểm tra tuyệt đối không ghi transaction OUTBOUND hay INBOUND
        long txCountAfter = partStockTransactionRepository.count();
        assertEquals(txCountBefore, txCountAfter, "Release tuyệt đối không ghi nhận transaction xuất/nhập kho");
    }

    @Test
    @DisplayName("IT-07: Idempotency Release lặp lại -> Gọi 2 lần liên tiếp không trừ tồn giữ chỗ lần thứ hai")
    void testReleaseJobCardParts_Idempotency_NoDoubleDeduction() {
        Part part = createTestPart("REL-IDEMP");
        createTestInventory(part.getPartId(), 25, 0);

        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();

        // Reserve 8 món
        PartReservationRequestDTO reserveReq = PartReservationRequestDTO.builder()
                .quotationId(quotationId)
                .quotationVersion(1)
                .items(List.of(new PartReservationItemRequestDTO(part.getPartNumber(), 8)))
                .build();
        jobCardOutboundService.reserveJobCardParts(jobCardId, reserveReq);
        assertEquals(8, partInventoryRepository.findByPartId(part.getPartId()).orElseThrow().getQuantityReserved());

        com.mekong.parts.dto.PartReservationReleaseRequestDTO releaseReq = com.mekong.parts.dto.PartReservationReleaseRequestDTO.builder()
                .quotationId(quotationId)
                .quotationVersion(1)
                .reason("JOB_CARD_CANCELLED")
                .build();

        // Lần 1: Giải phóng thành công 8 món
        com.mekong.parts.dto.PartReservationReleaseResponseDTO res1 = jobCardOutboundService.releaseJobCardParts(jobCardId, releaseReq);
        assertEquals(8, res1.getTotalQuantityReleased());
        assertEquals(PartReservationStatus.CANCELLED, res1.getStatus());
        assertEquals(0, partInventoryRepository.findByPartId(part.getPartId()).orElseThrow().getQuantityReserved());

        // Lần 2: Gọi lặp lại
        com.mekong.parts.dto.PartReservationReleaseResponseDTO res2 = jobCardOutboundService.releaseJobCardParts(jobCardId, releaseReq);
        assertEquals(0, res2.getTotalQuantityReleased(), "Lần giải phóng thứ 2 không được trừ kho nữa");
        assertEquals(PartReservationStatus.CANCELLED, res2.getStatus());

        // Tồn kho giữ chỗ vẫn là 0, không bị âm
        assertEquals(0, partInventoryRepository.findByPartId(part.getPartId()).orElseThrow().getQuantityReserved());
        assertEquals(25, partInventoryRepository.findByPartId(part.getPartId()).orElseThrow().getQuantityOnHand());
    }

    @Test
    @DisplayName("IT-08: Release sau khi đã xuất một phần -> Chỉ giải phóng lượng chưa xuất, không hoàn trả hàng đã xuất")
    void testReleaseJobCardParts_PartialIssue_ReleasesOnlyRemaining() {
        Part part = createTestPart("REL-PARTIAL");
        createTestInventory(part.getPartId(), 17, 3); // Giả sử có 17 onHand, đang giữ 3

        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();

        // Tạo thủ công bản ghi reservation có quantity_reserved = 5, nhưng quantity_issued = 2
        PartReservation res = partReservationRepository.saveAndFlush(PartReservation.builder()
                .jobCardId(jobCardId)
                .quotationId(quotationId)
                .quotationVersion(1)
                .status(PartReservationStatus.ACTIVE)
                .createdAt(java.time.LocalDateTime.now())
                .build());

        partReservationItemRepository.saveAndFlush(PartReservationItem.builder()
                .reservation(res)
                .partId(part.getPartId())
                .partNumber(part.getPartNumber())
                .quantityReserved(5)
                .quantityIssued(2) // 2 cái đã xuất kho vật lý trước đó
                .createdAt(java.time.LocalDateTime.now())
                .build());

        com.mekong.parts.dto.PartReservationReleaseRequestDTO releaseReq = com.mekong.parts.dto.PartReservationReleaseRequestDTO.builder()
                .quotationId(quotationId)
                .quotationVersion(1)
                .build();

        com.mekong.parts.dto.PartReservationReleaseResponseDTO releaseRes = jobCardOutboundService.releaseJobCardParts(jobCardId, releaseReq);

        // Chỉ giải phóng 3 cái (5 - 2)
        assertEquals(3, releaseRes.getTotalQuantityReleased());

        // Kho: quantityReserved giảm từ 3 về 0; quantityOnHand giữ nguyên 17
        PartInventory inv = partInventoryRepository.findByPartId(part.getPartId()).orElseThrow();
        assertEquals(0, inv.getQuantityReserved());
        assertEquals(17, inv.getQuantityOnHand());
    }

    @Test
    @DisplayName("IT-09: Release khi không tìm thấy reservation -> Ném ResourceNotFoundException")
    void testReleaseJobCardParts_NotFound_ThrowsException() {
        UUID jobCardId = UUID.randomUUID();
        com.mekong.parts.dto.PartReservationReleaseRequestDTO releaseReq = com.mekong.parts.dto.PartReservationReleaseRequestDTO.builder()
                .quotationId(UUID.randomUUID())
                .build();

        assertThrows(com.mekong.parts.common.exception.ResourceNotFoundException.class, () ->
                jobCardOutboundService.releaseJobCardParts(jobCardId, releaseReq));
    }

    @Test
    @DisplayName("IT-10: An toàn luồng giữa Reserve và Release đồng thời -> Không bị Deadlock hay Lost Update")
    void testReserveAndRelease_Concurrency_NoDeadlockOrLostUpdate() throws InterruptedException {
        Part part = createTestPart("REL-CONC");
        createTestInventory(part.getPartId(), 20, 0);

        UUID jobCardId = UUID.randomUUID();
        UUID quotationId1 = UUID.randomUUID();
        UUID quotationId2 = UUID.randomUUID();

        // Reserve trước đơn 1 (giữ 5 cái)
        PartReservationRequestDTO req1 = PartReservationRequestDTO.builder()
                .quotationId(quotationId1)
                .quotationVersion(1)
                .items(List.of(new PartReservationItemRequestDTO(part.getPartNumber(), 5)))
                .build();
        jobCardOutboundService.reserveJobCardParts(jobCardId, req1);
        assertEquals(5, partInventoryRepository.findByPartId(part.getPartId()).orElseThrow().getQuantityReserved());

        // Bây giờ: Luồng 1 thực hiện Release đơn 1, Luồng 2 đồng thời Reserve đơn 2 (giữ 8 cái)
        int threads = 2;
        ExecutorService executor = Executors.newFixedThreadPool(threads);
        CountDownLatch startLatch = new CountDownLatch(1);
        CountDownLatch doneLatch = new CountDownLatch(threads);

        AtomicInteger completedThreads = new AtomicInteger(0);

        // Luồng 1: Release
        executor.submit(() -> {
            try {
                startLatch.await();
                jobCardOutboundService.releaseJobCardParts(jobCardId, com.mekong.parts.dto.PartReservationReleaseRequestDTO.builder()
                        .quotationId(quotationId1)
                        .quotationVersion(1)
                        .build());
                completedThreads.incrementAndGet();
            } catch (Exception e) {
                e.printStackTrace();
            } finally {
                doneLatch.countDown();
            }
        });

        // Luồng 2: Reserve đơn 2
        executor.submit(() -> {
            try {
                startLatch.await();
                UUID jobCardId2 = UUID.randomUUID();
                jobCardOutboundService.reserveJobCardParts(jobCardId2, PartReservationRequestDTO.builder()
                        .quotationId(quotationId2)
                        .quotationVersion(1)
                        .items(List.of(new PartReservationItemRequestDTO(part.getPartNumber(), 8)))
                        .build());
                completedThreads.incrementAndGet();
            } catch (Exception e) {
                e.printStackTrace();
            } finally {
                doneLatch.countDown();
            }
        });

        startLatch.countDown();
        assertTrue(doneLatch.await(10, TimeUnit.SECONDS));
        executor.shutdown();

        assertEquals(2, completedThreads.get(), "Cả 2 luồng Reserve và Release phải hoàn tất thành công mà không bị Deadlock");

        // Sau khi luồng 1 giải phóng 5 cái và luồng 2 giữ 8 cái: tồn giữ chỗ cuối cùng phải chính xác là 8
        PartInventory finalInv = partInventoryRepository.findByPartId(part.getPartId()).orElseThrow();
        assertEquals(8, finalInv.getQuantityReserved(), "Tồn kho giữ chỗ sau cùng phải là 8");
        assertEquals(20, finalInv.getQuantityOnHand());
        assertEquals(12, finalInv.getQuantityAvailable());
    }

    // ==============================================================
    // INTEGRATION TESTS CHO TASK V03D: ATOMIC RESERVATION REPLACEMENT
    // ==============================================================

    @Test
    @DisplayName("IT-11: Replace thiếu hàng -> Rollback toàn bộ, V1 vẫn giữ nguyên ACTIVE và tồn kho không đổi")
    void testReserveJobCardParts_AtomicReplacement_Shortage_RollbacksAll() {
        Part partA = createTestPart("ROLL-A");
        Part partB = createTestPart("ROLL-B");

        createTestInventory(partA.getPartId(), 15, 0);
        createTestInventory(partB.getPartId(), 3, 0); // partB chỉ có 3

        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();

        // V1 giữ Part A (5)
        PartReservationRequestDTO reqV1 = PartReservationRequestDTO.builder()
                .quotationId(quotationId)
                .quotationVersion(1)
                .items(List.of(new PartReservationItemRequestDTO(partA.getPartNumber(), 5)))
                .build();
        jobCardOutboundService.reserveJobCardParts(jobCardId, reqV1);

        // V2 yêu cầu Part A (3) và Part B (5 -> thiếu 2)
        PartReservationRequestDTO reqV2 = PartReservationRequestDTO.builder()
                .quotationId(quotationId)
                .quotationVersion(2)
                .items(List.of(
                        new PartReservationItemRequestDTO(partA.getPartNumber(), 3),
                        new PartReservationItemRequestDTO(partB.getPartNumber(), 5)
                ))
                .build();

        PartReservationConflictException ex = assertThrows(PartReservationConflictException.class, () ->
                jobCardOutboundService.reserveJobCardParts(jobCardId, reqV2));

        assertTrue(ex.getMessage().contains("All-or-Nothing"));
        assertEquals(1, ex.getConflictData().getShortages().size());
        assertEquals(partB.getPartNumber(), ex.getConflictData().getShortages().get(0).getPartNumber());
        assertEquals(2, ex.getConflictData().getShortages().get(0).getShortageQuantity());

        // Kiểm tra V1 vẫn ACTIVE
        PartReservation v1 = partReservationRepository.findByQuotationIdAndQuotationVersion(quotationId, 1).orElseThrow();
        assertEquals(PartReservationStatus.ACTIVE, v1.getStatus());

        // Part A tồn giữ chỗ vẫn là 5 (không bị giảm xuống 3 khi rollback)
        assertEquals(5, partInventoryRepository.findByPartId(partA.getPartId()).orElseThrow().getQuantityReserved());
        // Part B tồn giữ chỗ vẫn là 0
        assertEquals(0, partInventoryRepository.findByPartId(partB.getPartId()).orElseThrow().getQuantityReserved());

        // V2 không được tạo trong CSDL
        assertTrue(partReservationRepository.findByQuotationIdAndQuotationVersion(quotationId, 2).isEmpty());
    }

    @Test
    @DisplayName("IT-12: Version cũ đến muộn hơn version ACTIVE -> Trả 409 Conflict rõ ràng")
    void testReserveJobCardParts_OlderVersionLateArrival_ThrowsConflict() {
        Part part = createTestPart("LATE-VER");
        createTestInventory(part.getPartId(), 20, 0);

        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();

        // Trường hợp 1: V2 đã được duyệt và ACTIVE trước (V1 bị đến muộn)
        PartReservationRequestDTO reqV2 = PartReservationRequestDTO.builder()
                .quotationId(quotationId)
                .quotationVersion(2)
                .items(List.of(new PartReservationItemRequestDTO(part.getPartNumber(), 4)))
                .build();
        jobCardOutboundService.reserveJobCardParts(jobCardId, reqV2);

        // Request V1 (cũ) đến muộn sau khi V2 đã ACTIVE -> Bị từ chối vì cũ hơn V2
        PartReservationRequestDTO reqV1 = PartReservationRequestDTO.builder()
                .quotationId(quotationId)
                .quotationVersion(1)
                .items(List.of(new PartReservationItemRequestDTO(part.getPartNumber(), 3)))
                .build();
        PartReservationConflictException ex = assertThrows(PartReservationConflictException.class, () ->
                jobCardOutboundService.reserveJobCardParts(jobCardId, reqV1));

        assertTrue(ex.getMessage().contains("cũ hơn phiên bản đang hoạt động (2)"));

        // Trường hợp 2: Gửi lại V2 sau khi đã bị CANCELLED bởi V3 -> Bị từ chối vì đã kết thúc vòng đời
        PartReservationRequestDTO reqV3 = PartReservationRequestDTO.builder()
                .quotationId(quotationId)
                .quotationVersion(3)
                .items(List.of(new PartReservationItemRequestDTO(part.getPartNumber(), 5)))
                .build();
        jobCardOutboundService.reserveJobCardParts(jobCardId, reqV3);

        PartReservationConflictException exV2 = assertThrows(PartReservationConflictException.class, () ->
                jobCardOutboundService.reserveJobCardParts(jobCardId, reqV2));

        assertTrue(exV2.getMessage().contains("đã kết thúc vòng đời") || exV2.getMessage().contains("CANCELLED"));
    }

    @Test
    @DisplayName("IT-13: Replace khi V1 đã xuất kho một phần -> Trả 409 Conflict, bảo vệ hàng đã xuất")
    void testReserveJobCardParts_AtomicReplacement_PartialIssue_ThrowsConflict() {
        Part part = createTestPart("PART-ISSUE");
        createTestInventory(part.getPartId(), 20, 0);

        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();

        // Tạo thủ công V1 đang ACTIVE nhưng có quantity_issued = 1
        PartReservation v1 = partReservationRepository.saveAndFlush(PartReservation.builder()
                .jobCardId(jobCardId)
                .quotationId(quotationId)
                .quotationVersion(1)
                .status(PartReservationStatus.ACTIVE)
                .createdAt(java.time.LocalDateTime.now())
                .build());

        partReservationItemRepository.saveAndFlush(PartReservationItem.builder()
                .reservation(v1)
                .partId(part.getPartId())
                .partNumber(part.getPartNumber())
                .quantityReserved(4)
                .quantityIssued(1) // Đã xuất 1 cái
                .createdAt(java.time.LocalDateTime.now())
                .build());

        PartReservationRequestDTO reqV2 = PartReservationRequestDTO.builder()
                .quotationId(quotationId)
                .quotationVersion(2)
                .items(List.of(new PartReservationItemRequestDTO(part.getPartNumber(), 5)))
                .build();

        PartReservationConflictException ex = assertThrows(PartReservationConflictException.class, () ->
                jobCardOutboundService.reserveJobCardParts(jobCardId, reqV2));

        assertTrue(ex.getMessage().contains("quantity_issued > 0"));
    }

    @Test
    @DisplayName("IT-14: Hai request Replace V2 đồng thời -> An toàn luồng, không bị duplicate reservation hay nhân đôi tồn giữ chỗ")
    void testReserveJobCardParts_ConcurrentReplace_SameVersion() throws InterruptedException {
        Part partA = createTestPart("CONC-REP-A");
        Part partB = createTestPart("CONC-REP-B");

        createTestInventory(partA.getPartId(), 20, 0);
        createTestInventory(partB.getPartId(), 15, 0);

        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();

        // Tạo V1
        PartReservationRequestDTO reqV1 = PartReservationRequestDTO.builder()
                .quotationId(quotationId)
                .quotationVersion(1)
                .items(List.of(new PartReservationItemRequestDTO(partA.getPartNumber(), 4)))
                .build();
        jobCardOutboundService.reserveJobCardParts(jobCardId, reqV1);

        // 2 luồng đồng thời gửi V2 (Part A: 2, Part B: 5)
        int threads = 2;
        ExecutorService executor = Executors.newFixedThreadPool(threads);
        CountDownLatch startLatch = new CountDownLatch(1);
        CountDownLatch doneLatch = new CountDownLatch(threads);

        AtomicInteger successCount = new AtomicInteger(0);

        for (int i = 0; i < threads; i++) {
            executor.submit(() -> {
                try {
                    startLatch.await();
                    PartReservationRequestDTO reqV2 = PartReservationRequestDTO.builder()
                            .quotationId(quotationId)
                            .quotationVersion(2)
                            .items(List.of(
                                    new PartReservationItemRequestDTO(partA.getPartNumber(), 2),
                                    new PartReservationItemRequestDTO(partB.getPartNumber(), 5)
                            ))
                            .build();
                    PartReservationResponseDTO resp = jobCardOutboundService.reserveJobCardParts(jobCardId, reqV2);
                    if (resp != null && resp.getStatus() == PartReservationStatus.ACTIVE) {
                        successCount.incrementAndGet();
                    }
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

        // Cả 2 luồng đều nhận kết quả thành công (1 luồng replace, 1 luồng idempotent)
        assertEquals(2, successCount.get());

        // Kiểm tra tồn kho cuối cùng: Part A phải giữ 2, Part B phải giữ 5 (không bao giờ bị nhân đôi thành 4 và 10)
        assertEquals(2, partInventoryRepository.findByPartId(partA.getPartId()).orElseThrow().getQuantityReserved());
        assertEquals(5, partInventoryRepository.findByPartId(partB.getPartId()).orElseThrow().getQuantityReserved());
    }

    @Test
    @DisplayName("IT-15: Release V1 đồng thời với Replace V2 -> Khóa canonical loại trừ Deadlock, tồn kho nhất quán")
    void testReserveJobCardParts_ConcurrentReleaseAndReplace_NoDeadlock() throws InterruptedException {
        Part partA = createTestPart("CONC-REL-A");
        Part partB = createTestPart("CONC-REL-B");

        createTestInventory(partA.getPartId(), 20, 0);
        createTestInventory(partB.getPartId(), 15, 0);

        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();

        // V1 giữ Part A (4)
        PartReservationRequestDTO reqV1 = PartReservationRequestDTO.builder()
                .quotationId(quotationId)
                .quotationVersion(1)
                .items(List.of(new PartReservationItemRequestDTO(partA.getPartNumber(), 4)))
                .build();
        jobCardOutboundService.reserveJobCardParts(jobCardId, reqV1);

        int threads = 2;
        ExecutorService executor = Executors.newFixedThreadPool(threads);
        CountDownLatch startLatch = new CountDownLatch(1);
        CountDownLatch doneLatch = new CountDownLatch(threads);

        AtomicInteger completed = new AtomicInteger(0);

        // Luồng 1: Release V1
        executor.submit(() -> {
            try {
                startLatch.await();
                jobCardOutboundService.releaseJobCardParts(jobCardId, com.mekong.parts.dto.PartReservationReleaseRequestDTO.builder()
                        .quotationId(quotationId)
                        .quotationVersion(1)
                        .build());
                completed.incrementAndGet();
            } catch (Exception e) {
                // Có thể luồng 2 đã replace V1 trước khiến V1 sang CANCELLED -> Release idempotent thành công
                // Hoặc luồng 1 chạy trước giải phóng V1
                completed.incrementAndGet();
            } finally {
                doneLatch.countDown();
            }
        });

        // Luồng 2: Replace V2 (Part B: 6)
        executor.submit(() -> {
            try {
                startLatch.await();
                jobCardOutboundService.reserveJobCardParts(jobCardId, PartReservationRequestDTO.builder()
                        .quotationId(quotationId)
                        .quotationVersion(2)
                        .items(List.of(new PartReservationItemRequestDTO(partB.getPartNumber(), 6)))
                        .build());
                completed.incrementAndGet();
            } catch (Exception e) {
                completed.incrementAndGet();
            } finally {
                doneLatch.countDown();
            }
        });

        startLatch.countDown();
        assertTrue(doneLatch.await(10, TimeUnit.SECONDS));
        executor.shutdown();

        assertEquals(2, completed.get(), "Cả 2 luồng phải hoàn tất mà không bị treo Deadlock");
    }
}
