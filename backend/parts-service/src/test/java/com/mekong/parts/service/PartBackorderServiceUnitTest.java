package com.mekong.parts.service;

import com.mekong.parts.client.OemFactoryClient;
import com.mekong.parts.common.exception.PartBackorderConflictException;
import com.mekong.parts.common.exception.ResourceNotFoundException;
import com.mekong.parts.dto.PartPurchaseOrderStatus;
import com.mekong.parts.dto.backorder.PartBackorderCreateRequestDTO;
import com.mekong.parts.dto.backorder.PartBackorderItemRequestDTO;
import com.mekong.parts.dto.backorder.PartBackorderResponseDTO;
import com.mekong.parts.dto.oem.OemPartsOrderResponseDTO;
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
import com.mekong.parts.service.impl.PartBackorderServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.math.BigInteger;
import java.nio.ByteBuffer;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Collections;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@DisplayName("PartBackorderService Unit Tests")
class PartBackorderServiceUnitTest {

    @Mock
    private PartPurchaseOrderRepository purchaseOrderRepository;

    @Mock
    private PartPOItemRepository poItemRepository;

    @Mock
    private PartRepository partRepository;

    @Mock
    private PartInventoryRepository partInventoryRepository;

    @Mock
    private PartStockTransactionRepository partStockTransactionRepository;

    @Mock
    private OemFactoryClient oemFactoryClient;

    @Mock
    private jakarta.persistence.EntityManager entityManager;

    private PartBackorderServiceImpl backorderService;

    private final UUID sampleJobCardId = UUID.fromString("64191316-db72-4b2a-bf31-08103cba7c01");
    private final UUID samplePartId = UUID.fromString("757ace36-a22f-48e9-bcfd-dc42b092e9c8");
    private Part samplePart;

    @BeforeEach
    void setUp() {
        backorderService = new PartBackorderServiceImpl(
                purchaseOrderRepository,
                poItemRepository,
                partRepository,
                partInventoryRepository,
                partStockTransactionRepository,
                oemFactoryClient,
                entityManager
        );

        samplePart = Part.builder()
                .partId(samplePartId)
                .partNumber("PT-000001")
                .partName("[Corolla Cross] Bộ má phanh trước chính hãng")
                .unit("Bộ")
                .unitCost(new BigDecimal("1350000.00"))
                .retailPrice(new BigDecimal("1850000.00"))
                .minSafetyStock(10)
                .build();
    }

    private String encodeExpectedPoNumber(UUID requestId) {
        ByteBuffer bb = ByteBuffer.wrap(new byte[16]);
        bb.putLong(requestId.getMostSignificantBits());
        bb.putLong(requestId.getLeastSignificantBits());
        String base36 = new BigInteger(1, bb.array()).toString(36).toUpperCase();
        return "BO-" + String.format("%25s", base36).replace(' ', '0');
    }

    @Test
    @DisplayName("createJobCardBackorder - Thành công đặt hàng sang OEM CONFIRMED -> ORDERED_FACTORY")
    void createJobCardBackorder_OemConfirmed_SetsOrderedFactory() {
        PartBackorderCreateRequestDTO request = PartBackorderCreateRequestDTO.builder()
                .items(List.of(
                        PartBackorderItemRequestDTO.builder()
                                .partNumber("PT-000001")
                                .quantity(2)
                                .build()
                ))
                .build();

        when(partRepository.findByPartNumberIn(List.of("PT-000001"))).thenReturn(List.of(samplePart));
        when(oemFactoryClient.placeOrder(any())).thenReturn(new OemPartsOrderResponseDTO(
                "PO-OEM-2026-9999", "CONFIRMED", "2026-11-28", "Đã tiếp nhận"
        ));
        when(purchaseOrderRepository.save(any(PartPurchaseOrder.class))).thenAnswer(invocation -> {
            PartPurchaseOrder po = invocation.getArgument(0);
            po.setPoId(UUID.randomUUID());
            return po;
        });
        when(partRepository.findAllById(anyCollection())).thenReturn(List.of(samplePart));

        PartBackorderResponseDTO response = backorderService.createJobCardBackorder(sampleJobCardId, request);

        assertNotNull(response);
        assertEquals(PartPurchaseOrderStatus.ORDERED_FACTORY, response.getOrderStatus(),
                "Khi OEM trả CONFIRMED thì trạng thái phải là ORDERED_FACTORY");
        assertEquals(LocalDate.of(2026, 11, 28), response.getExpectedDeliveryDate(),
                "ETA phải lấy đúng từ OEM phản hồi khi user không nhập");
        assertEquals(1, response.getTotalItems());
        assertEquals(2, response.getTotalQuantityOrdered());
    }

    @Test
    @DisplayName("createJobCardBackorder - Khi OEM không phản hồi/timeout -> Trạng thái DRAFT và ETA null")
    void createJobCardBackorder_OemOffline_SetsDraftAndNullEta() {
        PartBackorderCreateRequestDTO request = PartBackorderCreateRequestDTO.builder()
                .items(List.of(
                        PartBackorderItemRequestDTO.builder()
                                .partNumber("PT-000001")
                                .quantity(2)
                                .build()
                ))
                .build();

        when(partRepository.findByPartNumberIn(List.of("PT-000001"))).thenReturn(List.of(samplePart));
        when(oemFactoryClient.placeOrder(any())).thenReturn(null); // OEM timeout/offline
        when(purchaseOrderRepository.save(any(PartPurchaseOrder.class))).thenAnswer(invocation -> {
            PartPurchaseOrder po = invocation.getArgument(0);
            po.setPoId(UUID.randomUUID());
            return po;
        });
        when(partRepository.findAllById(anyCollection())).thenReturn(List.of(samplePart));

        PartBackorderResponseDTO response = backorderService.createJobCardBackorder(sampleJobCardId, request);

        assertNotNull(response);
        assertEquals(PartPurchaseOrderStatus.DRAFT, response.getOrderStatus(),
                "Khi OEM chưa tiếp nhận đơn, trạng thái đơn nội bộ phải là DRAFT, không được tự gán ORDERED_FACTORY");
        assertNull(response.getExpectedDeliveryDate(),
                "Khi chưa có ETA từ hãng và user không nhập, expectedDeliveryDate phải là null (không bịa plusDays(7))");
    }

    @Test
    @DisplayName("createJobCardBackorder - User nhập ETA thì ưu tiên ETA của user kể cả khi OEM offline")
    void createJobCardBackorder_UserEnteredEta_Preserved() {
        LocalDate userEta = LocalDate.of(2026, 12, 1);
        PartBackorderCreateRequestDTO request = PartBackorderCreateRequestDTO.builder()
                .items(List.of(
                        PartBackorderItemRequestDTO.builder()
                                .partNumber("PT-000001")
                                .quantity(1)
                                .build()
                ))
                .expectedDeliveryDate(userEta)
                .build();

        when(partRepository.findByPartNumberIn(List.of("PT-000001"))).thenReturn(List.of(samplePart));
        when(oemFactoryClient.placeOrder(any())).thenReturn(null);
        when(purchaseOrderRepository.save(any(PartPurchaseOrder.class))).thenAnswer(invocation -> {
            PartPurchaseOrder po = invocation.getArgument(0);
            po.setPoId(UUID.randomUUID());
            return po;
        });
        when(partRepository.findAllById(anyCollection())).thenReturn(List.of(samplePart));

        PartBackorderResponseDTO response = backorderService.createJobCardBackorder(sampleJobCardId, request);

        assertNotNull(response);
        assertEquals(userEta, response.getExpectedDeliveryDate(), "ETA do người dùng nhập phải được bảo toàn");
    }

    @Test
    @DisplayName("createJobCardBackorder - Idempotency Retry: Cùng requestId và cùng payload -> Trả về đơn cũ")
    void createJobCardBackorder_IdempotentRetry_ExactMatch_ReturnsExisting() {
        UUID requestId = UUID.fromString("a0000000-0000-0000-0000-000000000001");
        String expectedPoNumber = encodeExpectedPoNumber(requestId);

        PartPurchaseOrder existingPo = PartPurchaseOrder.builder()
                .poId(UUID.randomUUID())
                .poNumber(expectedPoNumber)
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .expectedDeliveryDate(LocalDate.now().plusDays(5))
                .createdAt(LocalDateTime.now())
                .build();
        existingPo.addItem(PartPOItem.builder()
                .poItemId(1)
                .partId(samplePartId)
                .quantityOrdered(2)
                .quantityReceived(0)
                .targetJobCardId(sampleJobCardId)
                .build());

        when(partRepository.findByPartNumberIn(List.of("PT-000001"))).thenReturn(List.of(samplePart));
        when(purchaseOrderRepository.findByPoNumber(expectedPoNumber)).thenReturn(Optional.of(existingPo));
        when(partRepository.findAllById(anyCollection())).thenReturn(List.of(samplePart));

        PartBackorderCreateRequestDTO request = PartBackorderCreateRequestDTO.builder()
                .requestId(requestId)
                .items(List.of(
                        PartBackorderItemRequestDTO.builder()
                                .partNumber("PT-000001")
                                .quantity(2)
                                .build()
                ))
                .build();

        PartBackorderResponseDTO response = backorderService.createJobCardBackorder(sampleJobCardId, request);

        assertNotNull(response);
        assertEquals(existingPo.getPoId(), response.getPoId());
        assertEquals(expectedPoNumber, response.getPoNumber());
        verify(purchaseOrderRepository, never()).save(any(PartPurchaseOrder.class));
    }

    @Test
    @DisplayName("createJobCardBackorder - Idempotency Conflict: Cùng requestId nhưng khác JobCardId -> Ném 409 Conflict")
    void createJobCardBackorder_IdempotencyConflict_DifferentJobCard_ThrowsConflict() {
        UUID requestId = UUID.fromString("a0000000-0000-0000-0000-000000000001");
        String expectedPoNumber = encodeExpectedPoNumber(requestId);

        UUID originalJobCardId = UUID.fromString("11111111-1111-1111-1111-111111111111");
        UUID differentJobCardId = UUID.fromString("22222222-2222-2222-2222-222222222222");

        PartPurchaseOrder existingPo = PartPurchaseOrder.builder()
                .poId(UUID.randomUUID())
                .poNumber(expectedPoNumber)
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .build();
        existingPo.addItem(PartPOItem.builder()
                .poItemId(1)
                .partId(samplePartId)
                .quantityOrdered(2)
                .targetJobCardId(originalJobCardId)
                .build());

        when(partRepository.findByPartNumberIn(List.of("PT-000001"))).thenReturn(List.of(samplePart));
        when(purchaseOrderRepository.findByPoNumber(expectedPoNumber)).thenReturn(Optional.of(existingPo));

        PartBackorderCreateRequestDTO request = PartBackorderCreateRequestDTO.builder()
                .requestId(requestId)
                .items(List.of(
                        PartBackorderItemRequestDTO.builder()
                                .partNumber("PT-000001")
                                .quantity(2)
                                .build()
                ))
                .build();

        assertThrows(PartBackorderConflictException.class, () ->
                backorderService.createJobCardBackorder(differentJobCardId, request));
    }

    @Test
    @DisplayName("createJobCardBackorder - Idempotency Conflict: Cùng requestId nhưng khác số lượng -> Ném 409 Conflict")
    void createJobCardBackorder_IdempotencyConflict_DifferentPayload_ThrowsConflict() {
        UUID requestId = UUID.fromString("a0000000-0000-0000-0000-000000000001");
        String expectedPoNumber = encodeExpectedPoNumber(requestId);

        PartPurchaseOrder existingPo = PartPurchaseOrder.builder()
                .poId(UUID.randomUUID())
                .poNumber(expectedPoNumber)
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .build();
        existingPo.addItem(PartPOItem.builder()
                .poItemId(1)
                .partId(samplePartId)
                .quantityOrdered(2) // đơn cũ sl 2
                .targetJobCardId(sampleJobCardId)
                .build());

        when(partRepository.findByPartNumberIn(List.of("PT-000001"))).thenReturn(List.of(samplePart));
        when(purchaseOrderRepository.findByPoNumber(expectedPoNumber)).thenReturn(Optional.of(existingPo));

        PartBackorderCreateRequestDTO requestWithDifferentQty = PartBackorderCreateRequestDTO.builder()
                .requestId(requestId)
                .items(List.of(
                        PartBackorderItemRequestDTO.builder()
                                .partNumber("PT-000001")
                                .quantity(5) // request mới sl 5
                                .build()
                ))
                .build();

        assertThrows(PartBackorderConflictException.class, () ->
                backorderService.createJobCardBackorder(sampleJobCardId, requestWithDifferentQty));
    }

    @Test
    @DisplayName("createJobCardBackorder - Báo lỗi khi mã phụ tùng không tồn tại")
    void createJobCardBackorder_PartNotFound_ThrowsException() {
        PartBackorderCreateRequestDTO request = PartBackorderCreateRequestDTO.builder()
                .items(List.of(
                        PartBackorderItemRequestDTO.builder()
                                .partNumber("PT-999999")
                                .quantity(1)
                                .build()
                ))
                .build();

        when(partRepository.findByPartNumberIn(List.of("PT-999999"))).thenReturn(Collections.emptyList());

        assertThrows(ResourceNotFoundException.class, () ->
                backorderService.createJobCardBackorder(sampleJobCardId, request));
        verify(purchaseOrderRepository, never()).save(any(PartPurchaseOrder.class));
    }

    @Test
    @DisplayName("receiveBackorder - Nhận đủ toàn bộ số lượng -> orderStatus = RECEIVED, cập nhật kho và giá vốn")
    void receiveBackorder_FullReceive_Success() {
        UUID poId = UUID.randomUUID();
        PartPurchaseOrder po = PartPurchaseOrder.builder()
                .poId(poId)
                .poNumber("BO-TEST-PO-001")
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .build();
        PartPOItem poItem = PartPOItem.builder()
                .poItemId(1)
                .partId(samplePartId)
                .quantityOrdered(4)
                .quantityReceived(0)
                .targetJobCardId(sampleJobCardId)
                .build();
        po.addItem(poItem);

        PartInventory inventory = PartInventory.builder()
                .inventoryId(1)
                .partId(samplePartId)
                .quantityOnHand(10)
                .quantityReserved(2)
                .warehouseLocation("KHO-A1")
                .build();

        when(purchaseOrderRepository.findByIdForUpdate(poId)).thenReturn(Optional.of(po));
        when(partRepository.findById(samplePartId)).thenReturn(Optional.of(samplePart));
        when(partRepository.findByIdForUpdate(samplePartId)).thenReturn(Optional.of(samplePart));
        when(partInventoryRepository.findByPartIdForUpdate(samplePartId)).thenReturn(Optional.of(inventory));
        when(partStockTransactionRepository.save(any(PartStockTransaction.class)))
                .thenAnswer(inv -> {
                    PartStockTransaction tx = inv.getArgument(0);
                    tx.setTransactionId(UUID.randomUUID());
                    return tx;
                });

        com.mekong.parts.dto.backorder.PartBackorderReceiveRequestDTO request =
                com.mekong.parts.dto.backorder.PartBackorderReceiveRequestDTO.builder()
                        .notes("Nhận đủ 4 bộ má phanh")
                        .items(List.of(
                                com.mekong.parts.dto.backorder.PartBackorderReceiveItemRequestDTO.builder()
                                        .poItemId(1)
                                        .partId(samplePartId)
                                        .quantity(4)
                                        .unitCost(BigDecimal.valueOf(120000))
                                        .build()
                        ))
                        .build();

        com.mekong.parts.dto.backorder.PartBackorderReceiveResponseDTO response =
                backorderService.receiveBackorder(poId, request);

        assertNotNull(response);
        assertEquals(PartPurchaseOrderStatus.RECEIVED, response.getOrderStatus());
        assertTrue(response.isFullyReceived());
        assertEquals(4, response.getTotalQuantityReceivedThisTime());

        // Kiểm tra số lượng tồn kho tăng đúng 4 đơn vị
        assertEquals(14, inventory.getQuantityOnHand());
        // Số lượng giữ chỗ KHÔNG được thay đổi
        assertEquals(2, inventory.getQuantityReserved());
        // Số lượng khả dụng tăng tương ứng
        assertEquals(12, response.getItems().get(0).getQuantityAvailable());

        // PO item đã nhận đủ 4/4
        assertEquals(4, poItem.getQuantityReceived());
        assertEquals(0, response.getItems().get(0).getRemainingQuantity());
    }

    @Test
    @DisplayName("receiveBackorder - Nhận một phần (Partial Receive) -> orderStatus = IN_TRANSIT, còn lại 2")
    void receiveBackorder_PartialReceive_Success() {
        UUID poId = UUID.randomUUID();
        PartPurchaseOrder po = PartPurchaseOrder.builder()
                .poId(poId)
                .poNumber("BO-TEST-PO-002")
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .build();
        PartPOItem poItem = PartPOItem.builder()
                .poItemId(1)
                .partId(samplePartId)
                .quantityOrdered(4)
                .quantityReceived(0)
                .targetJobCardId(sampleJobCardId)
                .build();
        po.addItem(poItem);

        PartInventory inventory = PartInventory.builder()
                .inventoryId(1)
                .partId(samplePartId)
                .quantityOnHand(5)
                .quantityReserved(0)
                .warehouseLocation("KHO-B2")
                .build();

        when(purchaseOrderRepository.findByIdForUpdate(poId)).thenReturn(Optional.of(po));
        when(partRepository.findById(samplePartId)).thenReturn(Optional.of(samplePart));
        when(partRepository.findByIdForUpdate(samplePartId)).thenReturn(Optional.of(samplePart));
        when(partInventoryRepository.findByPartIdForUpdate(samplePartId)).thenReturn(Optional.of(inventory));
        when(partStockTransactionRepository.save(any(PartStockTransaction.class)))
                .thenAnswer(inv -> {
                    PartStockTransaction tx = inv.getArgument(0);
                    tx.setTransactionId(UUID.randomUUID());
                    return tx;
                });

        com.mekong.parts.dto.backorder.PartBackorderReceiveRequestDTO request =
                com.mekong.parts.dto.backorder.PartBackorderReceiveRequestDTO.builder()
                        .items(List.of(
                                com.mekong.parts.dto.backorder.PartBackorderReceiveItemRequestDTO.builder()
                                        .poItemId(1)
                                        .quantity(2) // nhận 2 trong tổng số 4
                                        .unitCost(BigDecimal.valueOf(110000))
                                        .build()
                        ))
                        .build();

        com.mekong.parts.dto.backorder.PartBackorderReceiveResponseDTO response =
                backorderService.receiveBackorder(poId, request);

        assertNotNull(response);
        assertEquals(PartPurchaseOrderStatus.IN_TRANSIT, response.getOrderStatus());
        assertFalse(response.isFullyReceived());
        assertEquals(2, response.getTotalQuantityReceivedThisTime());
        assertEquals(2, poItem.getQuantityReceived());
        assertEquals(2, response.getItems().get(0).getRemainingQuantity());
        assertEquals(7, inventory.getQuantityOnHand());
    }

    @Test
    @DisplayName("receiveBackorder - Báo lỗi khi nhận vượt số lượng đặt còn lại")
    void receiveBackorder_OverReceive_ThrowsIllegalArgumentException() {
        UUID poId = UUID.randomUUID();
        PartPurchaseOrder po = PartPurchaseOrder.builder()
                .poId(poId)
                .poNumber("BO-TEST-PO-003")
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .build();
        PartPOItem poItem = PartPOItem.builder()
                .poItemId(1)
                .partId(samplePartId)
                .quantityOrdered(4)
                .quantityReceived(3) // đã nhận 3, chỉ còn 1
                .build();
        po.addItem(poItem);

        when(purchaseOrderRepository.findByIdForUpdate(poId)).thenReturn(Optional.of(po));

        com.mekong.parts.dto.backorder.PartBackorderReceiveRequestDTO request =
                com.mekong.parts.dto.backorder.PartBackorderReceiveRequestDTO.builder()
                        .items(List.of(
                                com.mekong.parts.dto.backorder.PartBackorderReceiveItemRequestDTO.builder()
                                        .poItemId(1)
                                        .quantity(2) // đòi nhận 2 -> vượt quá 1
                                        .unitCost(BigDecimal.valueOf(110000))
                                        .build()
                        ))
                        .build();

        assertThrows(IllegalArgumentException.class, () ->
                backorderService.receiveBackorder(poId, request));
    }

    @Test
    @DisplayName("receiveBackorder - Báo lỗi khi PO đang ở trạng thái DRAFT")
    void receiveBackorder_DraftPO_ThrowsIllegalStateException() {
        UUID poId = UUID.randomUUID();
        PartPurchaseOrder po = PartPurchaseOrder.builder()
                .poId(poId)
                .poNumber("BO-TEST-PO-DRAFT")
                .orderStatus(PartPurchaseOrderStatus.DRAFT)
                .build();

        when(purchaseOrderRepository.findByIdForUpdate(poId)).thenReturn(Optional.of(po));

        com.mekong.parts.dto.backorder.PartBackorderReceiveRequestDTO request =
                com.mekong.parts.dto.backorder.PartBackorderReceiveRequestDTO.builder()
                        .items(List.of(
                                com.mekong.parts.dto.backorder.PartBackorderReceiveItemRequestDTO.builder()
                                        .partId(samplePartId)
                                        .quantity(1)
                                        .unitCost(BigDecimal.valueOf(110000))
                                        .build()
                        ))
                        .build();

        assertThrows(IllegalStateException.class, () ->
                backorderService.receiveBackorder(poId, request));
    }

    @Test
    @DisplayName("receiveBackorder - Báo lỗi khi PO đã ở trạng thái RECEIVED")
    void receiveBackorder_AlreadyReceivedPO_ThrowsIllegalStateException() {
        UUID poId = UUID.randomUUID();
        PartPurchaseOrder po = PartPurchaseOrder.builder()
                .poId(poId)
                .poNumber("BO-TEST-PO-RECEIVED")
                .orderStatus(PartPurchaseOrderStatus.RECEIVED)
                .build();

        when(purchaseOrderRepository.findByIdForUpdate(poId)).thenReturn(Optional.of(po));

        com.mekong.parts.dto.backorder.PartBackorderReceiveRequestDTO request =
                com.mekong.parts.dto.backorder.PartBackorderReceiveRequestDTO.builder()
                        .items(List.of(
                                com.mekong.parts.dto.backorder.PartBackorderReceiveItemRequestDTO.builder()
                                        .partId(samplePartId)
                                        .quantity(1)
                                        .unitCost(BigDecimal.valueOf(110000))
                                        .build()
                        ))
                        .build();

        assertThrows(IllegalStateException.class, () ->
                backorderService.receiveBackorder(poId, request));
    }

    @Test
    @DisplayName("receiveBackorder - Idempotency Conflict: cùng requestId nhưng khác số lượng -> Ném 409 Conflict")
    void receiveBackorder_IdempotencyConflict_ThrowsConflict() {
        UUID poId = UUID.randomUUID();
        UUID requestId = UUID.randomUUID();

        PartStockTransaction existingTx = PartStockTransaction.builder()
                .transactionId(UUID.randomUUID())
                .partId(samplePartId)
                .referenceNumber("RCV-" + requestId)
                .quantityChanged(2) // đã nhận sl 2
                .unitCost(BigDecimal.valueOf(100000))
                .balanceQuantity(10)
                .balanceUnitCost(BigDecimal.valueOf(100000))
                .build();

        PartPurchaseOrder po = PartPurchaseOrder.builder()
                .poId(poId)
                .poNumber("BO-TEST-PO-CONFLICT")
                .orderStatus(PartPurchaseOrderStatus.IN_TRANSIT)
                .build();

        when(partStockTransactionRepository.findByReferenceNumber("RCV-" + requestId))
                .thenReturn(List.of(existingTx));
        when(purchaseOrderRepository.findById(poId)).thenReturn(Optional.of(po));

        com.mekong.parts.dto.backorder.PartBackorderReceiveRequestDTO requestWithDifferentQty =
                com.mekong.parts.dto.backorder.PartBackorderReceiveRequestDTO.builder()
                        .requestId(requestId)
                        .items(List.of(
                                com.mekong.parts.dto.backorder.PartBackorderReceiveItemRequestDTO.builder()
                                        .partId(samplePartId)
                                        .quantity(5) // gửi yêu cầu sl 5
                                        .unitCost(BigDecimal.valueOf(100000))
                                        .build()
                        ))
                        .build();

        assertThrows(PartBackorderConflictException.class, () ->
                backorderService.receiveBackorder(poId, requestWithDifferentQty));
    }
}
