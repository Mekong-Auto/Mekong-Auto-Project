package com.mekong.parts.service;

import com.mekong.parts.PartsServiceApplication;
import com.mekong.parts.common.exception.PartPurchaseOrderConflictException;
import com.mekong.parts.common.exception.ResourceNotFoundException;
import com.mekong.parts.dto.PartPurchaseOrderStatus;
import com.mekong.parts.dto.po.PartPurchaseOrderCreateRequestDTO;
import com.mekong.parts.dto.po.PartPurchaseOrderItemRequestDTO;
import com.mekong.parts.dto.po.PartPurchaseOrderResponseDTO;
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
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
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
@DisplayName("Integration Test: Nghiệp vụ Tạo Đơn Mua Hàng OEM (Purchase Orders) trên PostgreSQL 17 Thật")
class PartPurchaseOrderIntegrationIT {

    @Autowired
    private PartPurchaseOrderService purchaseOrderService;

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
    @DisplayName("Tạo OEM PO thành công: Lưu đúng PostgreSQL 17, mã PO-..., target_job_card_id và target_part_request_id đều là NULL")
    void testCreatePurchaseOrder_PersistsToPostgresTables() {
        UUID requestId = UUID.randomUUID();

        PartPurchaseOrderCreateRequestDTO request = PartPurchaseOrderCreateRequestDTO.builder()
                .requestId(requestId)
                .expectedDeliveryDate(LocalDate.now().plusDays(10))
                .notes("Đơn đặt hàng định kỳ bổ sung kho tổng")
                .items(List.of(
                        PartPurchaseOrderItemRequestDTO.builder()
                                .partNumber(testPart.getPartNumber())
                                .quantity(25)
                                .build()
                ))
                .build();

        PartPurchaseOrderResponseDTO response = purchaseOrderService.createPurchaseOrder(request);

        assertThat(response).isNotNull();
        assertThat(response.getPoId()).isNotNull();
        assertThat(response.getPoNumber()).startsWith("PO-");
        assertThat(response.getTotalItems()).isEqualTo(1);
        assertThat(response.getTotalQuantityOrdered()).isEqualTo(25);
        assertThat(response.getTotalQuantityReceived()).isZero();

        // Kiểm tra trực tiếp bảng parts_purchase_orders trong PostgreSQL
        PartPurchaseOrder dbPo = purchaseOrderRepository.findById(response.getPoId()).orElseThrow();
        assertThat(dbPo.getPoNumber()).isEqualTo(response.getPoNumber());
        assertThat(dbPo.getOrderStatus()).isNotNull();
        assertThat(dbPo.getOrderStatus()).isIn(PartPurchaseOrderStatus.ORDERED_FACTORY, PartPurchaseOrderStatus.DRAFT);

        // Kiểm tra trực tiếp bảng parts_po_items trong PostgreSQL
        List<PartPOItem> dbItems = poItemRepository.findByPurchaseOrder_PoId(response.getPoId());
        assertThat(dbItems).hasSize(1);
        PartPOItem dbItem = dbItems.get(0);
        assertThat(dbItem.getPartId()).isEqualTo(testPart.getPartId());
        assertThat(dbItem.getQuantityOrdered()).isEqualTo(25);
        assertThat(dbItem.getQuantityReceived()).isZero();
        assertThat(dbItem.getTargetJobCardId()).isNull(); // BẮT BUỘC NULL cho OEM PO
        assertThat(dbItem.getTargetPartRequestId()).isNull(); // BẮT BUỘC NULL cho OEM PO
    }

    @Test
    @DisplayName("Idempotency: Gửi lại cùng requestId và cùng payload -> Trả về đúng PO cũ, DB không tăng bản ghi")
    void testCreatePurchaseOrder_Idempotency_SameRequestId() {
        UUID sharedRequestId = UUID.randomUUID();

        PartPurchaseOrderCreateRequestDTO request = PartPurchaseOrderCreateRequestDTO.builder()
                .requestId(sharedRequestId)
                .notes("Đơn đặt thử nghiệm Idempotency")
                .items(List.of(
                        PartPurchaseOrderItemRequestDTO.builder()
                                .partNumber(testPart.getPartNumber())
                                .quantity(12)
                                .build()
                ))
                .build();

        PartPurchaseOrderResponseDTO firstResp = purchaseOrderService.createPurchaseOrder(request);
        long poCountBefore = purchaseOrderRepository.count();

        // Gửi lại lần 2
        PartPurchaseOrderResponseDTO secondResp = purchaseOrderService.createPurchaseOrder(request);
        long poCountAfter = purchaseOrderRepository.count();

        assertThat(secondResp.getPoId()).isEqualTo(firstResp.getPoId());
        assertThat(secondResp.getPoNumber()).isEqualTo(firstResp.getPoNumber());
        assertThat(poCountAfter).isEqualTo(poCountBefore);
    }

    @Test
    @DisplayName("Idempotency Conflict: Gửi lại cùng requestId nhưng khác số lượng -> Ném PartPurchaseOrderConflictException")
    void testCreatePurchaseOrder_Idempotency_PayloadMismatch_ThrowsConflict() {
        UUID sharedRequestId = UUID.randomUUID();

        PartPurchaseOrderCreateRequestDTO req1 = PartPurchaseOrderCreateRequestDTO.builder()
                .requestId(sharedRequestId)
                .items(List.of(
                        PartPurchaseOrderItemRequestDTO.builder().partNumber(testPart.getPartNumber()).quantity(10).build()
                ))
                .build();

        purchaseOrderService.createPurchaseOrder(req1);

        // Gửi lại cùng requestId nhưng đổi số lượng thành 20
        PartPurchaseOrderCreateRequestDTO req2 = PartPurchaseOrderCreateRequestDTO.builder()
                .requestId(sharedRequestId)
                .items(List.of(
                        PartPurchaseOrderItemRequestDTO.builder().partNumber(testPart.getPartNumber()).quantity(20).build()
                ))
                .build();

        assertThatThrownBy(() -> purchaseOrderService.createPurchaseOrder(req2))
                .isInstanceOf(PartPurchaseOrderConflictException.class)
                .hasMessageContaining("Payload Mismatch");
    }

    @Test
    @DisplayName("Ném ResourceNotFoundException khi đặt hàng mã phụ tùng không tồn tại")
    void testCreatePurchaseOrder_UnknownPart_ThrowsException() {
        PartPurchaseOrderCreateRequestDTO request = PartPurchaseOrderCreateRequestDTO.builder()
                .items(List.of(
                        PartPurchaseOrderItemRequestDTO.builder().partNumber("PT-NON-EXIST").quantity(1).build()
                ))
                .build();

        assertThatThrownBy(() -> purchaseOrderService.createPurchaseOrder(request))
                .isInstanceOf(ResourceNotFoundException.class)
                .hasMessageContaining("PT-NON-EXIST");
    }

    @Test
    @DisplayName("Concurrency: 4 luồng đồng thời gọi tạo OEM PO với cùng requestId được tuần tự hóa qua Advisory Lock")
    void testCreatePurchaseOrder_ConcurrentSameRequestId() throws InterruptedException {
        int threadCount = 4;
        ExecutorService executorService = Executors.newFixedThreadPool(threadCount);
        CountDownLatch startLatch = new CountDownLatch(1);
        CountDownLatch doneLatch = new CountDownLatch(threadCount);
        UUID sharedRequestId = UUID.randomUUID();
        AtomicInteger successCount = new AtomicInteger(0);

        PartPurchaseOrderCreateRequestDTO request = PartPurchaseOrderCreateRequestDTO.builder()
                .requestId(sharedRequestId)
                .notes("Kiểm thử Concurrency Advisory Lock")
                .items(List.of(
                        PartPurchaseOrderItemRequestDTO.builder().partNumber(testPart.getPartNumber()).quantity(8).build()
                ))
                .build();

        for (int i = 0; i < threadCount; i++) {
            executorService.submit(() -> {
                try {
                    startLatch.await();
                    PartPurchaseOrderResponseDTO resp = purchaseOrderService.createPurchaseOrder(request);
                    if (resp != null && resp.getPoNumber() != null) {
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

        // Khẳng định: Trong DB chỉ có duy nhất 1 PO được tạo
        String expectedPoNumber = "PO-" + generateDeterministicBase36(sharedRequestId);
        assertThat(purchaseOrderRepository.findByPoNumber(expectedPoNumber)).isPresent();
    }

    @Test
    @DisplayName("Giai đoạn 2: getPurchaseOrders lọc phân trang và TUYỆT ĐỐI không trả nhầm đơn Backorder gắn Job Card")
    void testGetPurchaseOrders_PaginationAndFilters_ExcludesBackorders() {
        // 1. Tạo 1 OEM PO bổ sung kho
        PartPurchaseOrder oemPo = PartPurchaseOrder.builder()
                .poNumber("PO-OEM-IT-PAGINATION-" + UUID.randomUUID().toString().substring(0, 8))
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .createdBy(UUID.randomUUID())
                .createdAt(LocalDateTime.now(ZoneOffset.UTC))
                .build();
        PartPOItem oemItem = PartPOItem.builder()
                .partId(testPart.getPartId())
                .quantityOrdered(50)
                .quantityReceived(10)
                .targetJobCardId(null)
                .targetPartRequestId(null)
                .build();
        oemPo.addItem(oemItem);
        PartPurchaseOrder savedOemPo = purchaseOrderRepository.save(oemPo);

        // 2. Tạo 1 Backorder gắn Job Card xưởng
        PartPurchaseOrder backorderPo = PartPurchaseOrder.builder()
                .poNumber("BO-JOB-IT-EXCLUDE-" + UUID.randomUUID().toString().substring(0, 8))
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .createdBy(UUID.randomUUID())
                .createdAt(LocalDateTime.now(ZoneOffset.UTC))
                .build();
        PartPOItem backorderItem = PartPOItem.builder()
                .partId(testPart.getPartId())
                .quantityOrdered(5)
                .quantityReceived(0)
                .targetJobCardId(UUID.randomUUID()) // Gắn Job Card!
                .build();
        backorderPo.addItem(backorderItem);
        PartPurchaseOrder savedBackorderPo = purchaseOrderRepository.save(backorderPo);

        // 3. Tra cứu danh sách đơn mua hàng OEM qua Service
        Page<PartPurchaseOrderResponseDTO> resultPage = purchaseOrderService.getPurchaseOrders(
                PartPurchaseOrderStatus.ORDERED_FACTORY,
                LocalDate.now().minusDays(1),
                LocalDate.now().plusDays(1),
                PageRequest.of(0, 50));

        assertThat(resultPage).isNotNull();
        List<PartPurchaseOrderResponseDTO> content = resultPage.getContent();

        // Xác minh: Chứa savedOemPo
        boolean containsOemPo = content.stream()
                .anyMatch(dto -> dto.getPoId().equals(savedOemPo.getPoId()));
        assertThat(containsOemPo).isTrue();

        // Xác minh: TUYỆT ĐỐI KHÔNG chứa savedBackorderPo
        boolean containsBackorderPo = content.stream()
                .anyMatch(dto -> dto.getPoId().equals(savedBackorderPo.getPoId()));
        assertThat(containsBackorderPo).isFalse();

        // Xác minh toàn bộ các đơn trả về đều có poNumber bắt đầu bằng PO-
        assertThat(content).allMatch(dto -> dto.getPoNumber().startsWith("PO-"));
    }

    @Test
    @DisplayName("Giai đoạn 2: getPurchaseOrderById trả về chi tiết đơn và ném 404 nếu là đơn Backorder hoặc không tồn tại")
    void testGetPurchaseOrderById_SuccessAndExcludesBackorders() {
        // 1. Tạo 1 OEM PO bổ sung kho
        PartPurchaseOrder oemPo = PartPurchaseOrder.builder()
                .poNumber("PO-DETAIL-IT-" + UUID.randomUUID().toString().substring(0, 8))
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .createdBy(UUID.randomUUID())
                .createdAt(LocalDateTime.now(ZoneOffset.UTC))
                .build();
        PartPOItem oemItem = PartPOItem.builder()
                .partId(testPart.getPartId())
                .quantityOrdered(30)
                .quantityReceived(12)
                .targetJobCardId(null)
                .build();
        oemPo.addItem(oemItem);
        PartPurchaseOrder savedOemPo = purchaseOrderRepository.save(oemPo);

        // 2. Tạo 1 Backorder gắn Job Card
        PartPurchaseOrder backorderPo = PartPurchaseOrder.builder()
                .poNumber("BO-DETAIL-IT-" + UUID.randomUUID().toString().substring(0, 8))
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .createdBy(UUID.randomUUID())
                .createdAt(LocalDateTime.now(ZoneOffset.UTC))
                .build();
        PartPOItem boItem = PartPOItem.builder()
                .partId(testPart.getPartId())
                .quantityOrdered(4)
                .quantityReceived(0)
                .targetJobCardId(UUID.randomUUID())
                .build();
        backorderPo.addItem(boItem);
        PartPurchaseOrder savedBoPo = purchaseOrderRepository.save(backorderPo);

        // 3. Tra cứu OEM PO thành công
        PartPurchaseOrderResponseDTO oemDetail = purchaseOrderService.getPurchaseOrderById(savedOemPo.getPoId());
        assertThat(oemDetail).isNotNull();
        assertThat(oemDetail.getPoId()).isEqualTo(savedOemPo.getPoId());
        assertThat(oemDetail.getPoNumber()).isEqualTo(savedOemPo.getPoNumber());
        assertThat(oemDetail.getTotalQuantityOrdered()).isEqualTo(30);
        assertThat(oemDetail.getTotalQuantityReceived()).isEqualTo(12);
        assertThat(oemDetail.getItems()).hasSize(1);
        assertThat(oemDetail.getItems().get(0).getQuantityPending()).isEqualTo(18);

        // 4. Tra cứu với ID của Backorder -> Phải ném ResourceNotFoundException (404)
        assertThatThrownBy(() -> purchaseOrderService.getPurchaseOrderById(savedBoPo.getPoId()))
                .isInstanceOf(ResourceNotFoundException.class)
                .hasMessageContaining("Không tìm thấy đơn mua hàng OEM bổ sung kho với poId: " + savedBoPo.getPoId());

        // 5. Tra cứu với ID ngẫu nhiên không tồn tại -> Phải ném ResourceNotFoundException (404)
        UUID nonExistingId = UUID.randomUUID();
        assertThatThrownBy(() -> purchaseOrderService.getPurchaseOrderById(nonExistingId))
                .isInstanceOf(ResourceNotFoundException.class)
                .hasMessageContaining("Không tìm thấy đơn mua hàng OEM bổ sung kho với poId: " + nonExistingId);
    }

    private String generateDeterministicBase36(UUID requestId) {
        java.nio.ByteBuffer bb = java.nio.ByteBuffer.wrap(new byte[16]);
        bb.putLong(requestId.getMostSignificantBits());
        bb.putLong(requestId.getLeastSignificantBits());
        byte[] bytes = bb.array();
        java.math.BigInteger bigInt = new java.math.BigInteger(1, bytes);
        String base36 = bigInt.toString(36).toUpperCase();
        return String.format("%25s", base36).replace(' ', '0');
    }
}
