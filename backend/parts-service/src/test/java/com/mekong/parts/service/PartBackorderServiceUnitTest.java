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
import com.mekong.parts.entity.PartPOItem;
import com.mekong.parts.entity.PartPurchaseOrder;
import com.mekong.parts.repository.PartPOItemRepository;
import com.mekong.parts.repository.PartPurchaseOrderRepository;
import com.mekong.parts.repository.PartRepository;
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
    private OemFactoryClient oemFactoryClient;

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
                oemFactoryClient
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
}
