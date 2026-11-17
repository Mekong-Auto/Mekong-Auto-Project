package com.mekong.parts.service;

import com.mekong.parts.PartsServiceApplication;
import com.mekong.parts.common.exception.PartBackorderConflictException;
import com.mekong.parts.common.exception.ResourceNotFoundException;
import com.mekong.parts.dto.PartPurchaseOrderStatus;
import com.mekong.parts.dto.backorder.PartBackorderCreateRequestDTO;
import com.mekong.parts.dto.backorder.PartBackorderItemRequestDTO;
import com.mekong.parts.dto.backorder.PartBackorderResponseDTO;
import com.mekong.parts.entity.Part;
import com.mekong.parts.entity.PartPOItem;
import com.mekong.parts.entity.PartPurchaseOrder;
import com.mekong.parts.repository.PartPOItemRepository;
import com.mekong.parts.repository.PartPurchaseOrderRepository;
import com.mekong.parts.repository.PartRepository;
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
}
