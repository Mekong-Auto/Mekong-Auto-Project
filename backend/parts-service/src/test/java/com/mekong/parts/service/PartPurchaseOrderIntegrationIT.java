package com.mekong.parts.service;

import com.mekong.parts.PartsServiceApplication;
import com.mekong.parts.common.exception.PartPurchaseOrderConflictException;
import com.mekong.parts.common.exception.ResourceNotFoundException;
import com.mekong.parts.dto.PartPurchaseOrderStatus;
import com.mekong.parts.dto.po.PartPurchaseOrderCreateRequestDTO;
import com.mekong.parts.dto.po.PartPurchaseOrderItemRequestDTO;
import com.mekong.parts.dto.po.PartPurchaseOrderReceiveItemRequestDTO;
import com.mekong.parts.dto.po.PartPurchaseOrderReceiveItemResponseDTO;
import com.mekong.parts.dto.po.PartPurchaseOrderReceiveRequestDTO;
import com.mekong.parts.dto.po.PartPurchaseOrderReceiveResponseDTO;
import com.mekong.parts.dto.po.PartPurchaseOrderResponseDTO;
import com.mekong.parts.entity.Part;
import com.mekong.parts.entity.PartInventory;
import com.mekong.parts.entity.PartPOItem;
import com.mekong.parts.entity.PartPurchaseOrder;
import com.mekong.parts.entity.PartStockTransaction;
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

    @Autowired
    private PartInventoryRepository partInventoryRepository;

    @Autowired
    private PartStockTransactionRepository stockTransactionRepository;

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

    @Test
    @DisplayName("Giai đoạn 3: Nhận hàng OEM từng phần và nhận đủ toàn bộ -> Cập nhật tồn kho, giá vốn và lịch sử giao dịch")
    void testReceivePurchaseOrder_PartialAndFullReceive_VerifiesDatabase() {
        // 1. Tạo 1 OEM PO ở trạng thái ORDERED_FACTORY với 20 bộ má phanh
        PartPurchaseOrder oemPo = PartPurchaseOrder.builder()
                .poNumber("PO-RCV-IT-" + UUID.randomUUID().toString().substring(0, 8))
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .createdBy(UUID.randomUUID())
                .createdAt(LocalDateTime.now(ZoneOffset.UTC))
                .build();
        PartPOItem poItem = PartPOItem.builder()
                .partId(testPart.getPartId())
                .quantityOrdered(20)
                .quantityReceived(0)
                .targetJobCardId(null)
                .targetPartRequestId(null)
                .build();
        oemPo.addItem(poItem);
        PartPurchaseOrder savedPo = purchaseOrderRepository.save(oemPo);

        // Khởi tạo hoặc cập nhật inventory ban đầu cho testPart
        PartInventory inventory = partInventoryRepository.findByPartId(testPart.getPartId()).orElseGet(() ->
                partInventoryRepository.save(PartInventory.builder()
                        .partId(testPart.getPartId())
                        .quantityOnHand(10)
                        .quantityReserved(0)
                        .warehouseLocation("KHO-A-01-01")
                        .build())
        );
        inventory.setQuantityOnHand(10);
        inventory.setQuantityReserved(0);
        partInventoryRepository.save(inventory);

        testPart.setUnitCost(new BigDecimal("1350000.00"));
        partRepository.save(testPart);

        // 2. Nhận đợt 1 (từng phần: 8 cái với đơn giá 1.450.000)
        UUID reqId1 = UUID.randomUUID();
        PartPurchaseOrderReceiveRequestDTO receiveReq1 = PartPurchaseOrderReceiveRequestDTO.builder()
                .requestId(reqId1)
                .referenceNumber("DN-OEM-001")
                .notes("Nhận đợt 1 xe giao hàng")
                .items(List.of(
                        PartPurchaseOrderReceiveItemRequestDTO.builder()
                                .partNumber(testPart.getPartNumber())
                                .quantity(8)
                                .unitCost(new BigDecimal("1450000.00"))
                                .build()
                ))
                .build();

        PartPurchaseOrderReceiveResponseDTO resp1 = purchaseOrderService.receivePurchaseOrder(savedPo.getPoId(), receiveReq1);

        assertThat(resp1).isNotNull();
        assertThat(resp1.getOrderStatus()).isEqualTo(PartPurchaseOrderStatus.IN_TRANSIT);
        assertThat(resp1.isFullyReceived()).isFalse();
        assertThat(resp1.getTotalQuantityReceivedThisTime()).isEqualTo(8);
        assertThat(resp1.getItems()).hasSize(1);

        PartPurchaseOrderReceiveItemResponseDTO itemResp1 = resp1.getItems().get(0);
        assertThat(itemResp1.getQuantityReceivedThisTime()).isEqualTo(8);
        assertThat(itemResp1.getTotalQuantityReceived()).isEqualTo(8);
        assertThat(itemResp1.getRemainingQuantity()).isEqualTo(12);
        assertThat(itemResp1.getPreviousQuantityOnHand()).isEqualTo(10);
        assertThat(itemResp1.getNewQuantityOnHand()).isEqualTo(18);
        assertThat(itemResp1.getStockTransactionId()).isNotNull();

        // Kiểm tra database sau đợt 1
        PartPurchaseOrder poAfter1 = purchaseOrderRepository.findById(savedPo.getPoId()).orElseThrow();
        assertThat(poAfter1.getOrderStatus()).isEqualTo(PartPurchaseOrderStatus.IN_TRANSIT);
        PartPOItem itemAfter1 = poItemRepository.findByPurchaseOrder_PoId(savedPo.getPoId()).get(0);
        assertThat(itemAfter1.getQuantityReceived()).isEqualTo(8);

        PartInventory invAfter1 = partInventoryRepository.findByPartId(testPart.getPartId()).orElseThrow();
        assertThat(invAfter1.getQuantityOnHand()).isEqualTo(18);

        // Giá vốn bình quân: (10 * 1350000 + 8 * 1450000) / 18 = (13500000 + 11600000) / 18 = 25100000 / 18 = 1394444.44
        Part partAfter1 = partRepository.findById(testPart.getPartId()).orElseThrow();
        assertThat(partAfter1.getUnitCost()).isEqualByComparingTo("1394444.44");

        // 3. Idempotency test: Gửi lại đợt 1 với cùng requestId và payload
        PartPurchaseOrderReceiveResponseDTO replayResp = purchaseOrderService.receivePurchaseOrder(savedPo.getPoId(), receiveReq1);
        assertThat(replayResp.getTotalQuantityReceivedThisTime()).isEqualTo(8);

        // Kiểm tra tồn kho không bị cộng thêm lần 2
        PartInventory invReplay = partInventoryRepository.findByPartId(testPart.getPartId()).orElseThrow();
        assertThat(invReplay.getQuantityOnHand()).isEqualTo(18);

        // 4. Nhận đợt 2 (nhận đủ nốt 12 cái còn lại với đơn giá 1.400.000)
        UUID reqId2 = UUID.randomUUID();
        PartPurchaseOrderReceiveRequestDTO receiveReq2 = PartPurchaseOrderReceiveRequestDTO.builder()
                .requestId(reqId2)
                .referenceNumber("DN-OEM-002")
                .notes("Nhận đủ nốt số lượng còn lại")
                .items(List.of(
                        PartPurchaseOrderReceiveItemRequestDTO.builder()
                                .partNumber(testPart.getPartNumber())
                                .quantity(12)
                                .unitCost(new BigDecimal("1400000.00"))
                                .build()
                ))
                .build();

        PartPurchaseOrderReceiveResponseDTO resp2 = purchaseOrderService.receivePurchaseOrder(savedPo.getPoId(), receiveReq2);

        assertThat(resp2).isNotNull();
        assertThat(resp2.getOrderStatus()).isEqualTo(PartPurchaseOrderStatus.RECEIVED);
        assertThat(resp2.isFullyReceived()).isTrue();
        assertThat(resp2.getTotalQuantityReceivedThisTime()).isEqualTo(12);

        // Kiểm tra database sau đợt 2: PO đã hoàn thành đầy đủ
        PartPurchaseOrder poAfter2 = purchaseOrderRepository.findById(savedPo.getPoId()).orElseThrow();
        assertThat(poAfter2.getOrderStatus()).isEqualTo(PartPurchaseOrderStatus.RECEIVED);
        PartPOItem itemAfter2 = poItemRepository.findByPurchaseOrder_PoId(savedPo.getPoId()).get(0);
        assertThat(itemAfter2.getQuantityReceived()).isEqualTo(20);

        PartInventory invAfter2 = partInventoryRepository.findByPartId(testPart.getPartId()).orElseThrow();
        assertThat(invAfter2.getQuantityOnHand()).isEqualTo(30);

        // Giao dịch kho
        List<PartStockTransaction> txList = stockTransactionRepository.findByPartIdOrderByCreatedAtDesc(testPart.getPartId());
        assertThat(txList).isNotEmpty();
        assertThat(txList.stream().anyMatch(t -> ("RCV-OEM-" + reqId1).equals(t.getReferenceNumber()))).isTrue();
        assertThat(txList.stream().anyMatch(t -> ("RCV-OEM-" + reqId2).equals(t.getReferenceNumber()))).isTrue();
    }

    @Test
    @DisplayName("Giai đoạn 3: Nhận hàng thất bại khi PO đang ở DRAFT -> Bắn IllegalStateException")
    void testReceivePurchaseOrder_DraftStatus_ThrowsIllegalStateException() {
        PartPurchaseOrder draftPo = PartPurchaseOrder.builder()
                .poNumber("PO-DRAFT-RCV-" + UUID.randomUUID().toString().substring(0, 8))
                .orderStatus(PartPurchaseOrderStatus.DRAFT)
                .createdBy(UUID.randomUUID())
                .createdAt(LocalDateTime.now(ZoneOffset.UTC))
                .build();
        draftPo.addItem(PartPOItem.builder().partId(testPart.getPartId()).quantityOrdered(10).quantityReceived(0).build());
        PartPurchaseOrder savedPo = purchaseOrderRepository.save(draftPo);

        PartPurchaseOrderReceiveRequestDTO request = PartPurchaseOrderReceiveRequestDTO.builder()
                .items(List.of(
                        PartPurchaseOrderReceiveItemRequestDTO.builder()
                                .partNumber(testPart.getPartNumber())
                                .quantity(5)
                                .unitCost(new BigDecimal("1350000.00"))
                                .build()
                ))
                .build();

        assertThatThrownBy(() -> purchaseOrderService.receivePurchaseOrder(savedPo.getPoId(), request))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("Không thể nhận hàng cho đơn đặt hàng đang ở trạng thái DRAFT");
    }

    @Test
    @DisplayName("Giai đoạn 3: Nhận hàng thất bại khi đơn PO đã hoàn thành nhận đủ (RECEIVED) -> Bắn IllegalStateException")
    void testReceivePurchaseOrder_AlreadyReceived_ThrowsIllegalStateException() {
        PartPurchaseOrder receivedPo = PartPurchaseOrder.builder()
                .poNumber("PO-ALREADY-RCV-" + UUID.randomUUID().toString().substring(0, 8))
                .orderStatus(PartPurchaseOrderStatus.RECEIVED)
                .createdBy(UUID.randomUUID())
                .createdAt(LocalDateTime.now(ZoneOffset.UTC))
                .build();
        receivedPo.addItem(PartPOItem.builder().partId(testPart.getPartId()).quantityOrdered(10).quantityReceived(10).build());
        PartPurchaseOrder savedPo = purchaseOrderRepository.save(receivedPo);

        PartPurchaseOrderReceiveRequestDTO request = PartPurchaseOrderReceiveRequestDTO.builder()
                .items(List.of(
                        PartPurchaseOrderReceiveItemRequestDTO.builder()
                                .partNumber(testPart.getPartNumber())
                                .quantity(1)
                                .unitCost(new BigDecimal("1350000.00"))
                                .build()
                ))
                .build();

        assertThatThrownBy(() -> purchaseOrderService.receivePurchaseOrder(savedPo.getPoId(), request))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("Đơn đặt hàng đã hoàn thành nhận hàng đủ (RECEIVED)");
    }

    @Test
    @DisplayName("Giai đoạn 3: Nhận hàng thất bại khi nhận vượt số lượng đặt còn lại -> Bắn IllegalArgumentException")
    void testReceivePurchaseOrder_ExceedOrderedQuantity_ThrowsIllegalArgumentException() {
        PartPurchaseOrder po = PartPurchaseOrder.builder()
                .poNumber("PO-EXCEED-RCV-" + UUID.randomUUID().toString().substring(0, 8))
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .createdBy(UUID.randomUUID())
                .createdAt(LocalDateTime.now(ZoneOffset.UTC))
                .build();
        po.addItem(PartPOItem.builder().partId(testPart.getPartId()).quantityOrdered(10).quantityReceived(8).build());
        PartPurchaseOrder savedPo = purchaseOrderRepository.save(po);

        PartPurchaseOrderReceiveRequestDTO request = PartPurchaseOrderReceiveRequestDTO.builder()
                .items(List.of(
                        PartPurchaseOrderReceiveItemRequestDTO.builder()
                                .partNumber(testPart.getPartNumber())
                                .quantity(5) // Còn 2 nhưng yêu cầu nhận 5
                                .unitCost(new BigDecimal("1350000.00"))
                                .build()
                ))
                .build();

        assertThatThrownBy(() -> purchaseOrderService.receivePurchaseOrder(savedPo.getPoId(), request))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("vượt quá số lượng đặt còn lại");
    }

    @Test
    @DisplayName("Giai đoạn 3: Nhận hàng thất bại khi gọi API OEM với đơn Backorder gắn Job Card -> Bắn ResourceNotFoundException (404)")
    void testReceivePurchaseOrder_BackorderPo_ThrowsResourceNotFoundException() {
        PartPurchaseOrder backorderPo = PartPurchaseOrder.builder()
                .poNumber("BO-JOB-RCV-" + UUID.randomUUID().toString().substring(0, 8))
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .createdBy(UUID.randomUUID())
                .createdAt(LocalDateTime.now(ZoneOffset.UTC))
                .build();
        backorderPo.addItem(PartPOItem.builder().partId(testPart.getPartId()).quantityOrdered(5).targetJobCardId(UUID.randomUUID()).build());
        PartPurchaseOrder savedPo = purchaseOrderRepository.save(backorderPo);

        PartPurchaseOrderReceiveRequestDTO request = PartPurchaseOrderReceiveRequestDTO.builder()
                .items(List.of(
                        PartPurchaseOrderReceiveItemRequestDTO.builder()
                                .partNumber(testPart.getPartNumber())
                                .quantity(2)
                                .unitCost(new BigDecimal("1350000.00"))
                                .build()
                ))
                .build();

        assertThatThrownBy(() -> purchaseOrderService.receivePurchaseOrder(savedPo.getPoId(), request))
                .isInstanceOf(ResourceNotFoundException.class)
                .hasMessageContaining("không phải là đơn mua hàng OEM bổ sung kho");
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
