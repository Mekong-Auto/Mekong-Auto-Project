package com.mekong.parts.service;

import com.mekong.parts.client.OemFactoryClient;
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
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Collections;
import java.util.List;
import java.util.Optional;
import java.util.Set;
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

    @Test
    @DisplayName("createJobCardBackorder - Thành công tạo đơn Backorder và liên kết target_job_card_id")
    void createJobCardBackorder_Success() {
        PartBackorderCreateRequestDTO request = PartBackorderCreateRequestDTO.builder()
                .items(List.of(
                        PartBackorderItemRequestDTO.builder()
                                .partNumber("PT-000001")
                                .quantity(2)
                                .build()
                ))
                .expectedDeliveryDate(LocalDate.of(2026, 11, 25))
                .build();

        when(partRepository.findByPartNumberIn(List.of("PT-000001"))).thenReturn(List.of(samplePart));
        when(purchaseOrderRepository.save(any(PartPurchaseOrder.class))).thenAnswer(invocation -> {
            PartPurchaseOrder po = invocation.getArgument(0);
            po.setPoId(UUID.randomUUID());
            return po;
        });
        when(partRepository.findAllById(anyCollection())).thenReturn(List.of(samplePart));

        PartBackorderResponseDTO response = backorderService.createJobCardBackorder(sampleJobCardId, request);

        assertNotNull(response);
        assertNotNull(response.getPoId());
        assertTrue(response.getPoNumber().startsWith("BO-"));
        assertEquals(PartPurchaseOrderStatus.ORDERED_FACTORY, response.getOrderStatus());
        assertEquals(LocalDate.of(2026, 11, 25), response.getExpectedDeliveryDate());
        assertEquals(1, response.getTotalItems());
        assertEquals(2, response.getTotalQuantityOrdered());
        assertEquals(0, response.getTotalQuantityReceived());
        assertEquals(sampleJobCardId, response.getItems().get(0).getTargetJobCardId());

        verify(purchaseOrderRepository, times(1)).save(any(PartPurchaseOrder.class));
    }

    @Test
    @DisplayName("createJobCardBackorder - Idempotency Retry: gửi lại cùng requestId trả về đơn cũ không tạo mới")
    void createJobCardBackorder_IdempotentRetry() {
        UUID requestId = UUID.fromString("a0000000-0000-0000-0000-000000000001");
        String expectedPoNumber = "BO-" + requestId.toString().replace("-", "").substring(0, 24).toUpperCase();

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
    @DisplayName("createJobCardBackorder - Báo lỗi khi jobCardId null")
    void createJobCardBackorder_NullJobCardId_ThrowsException() {
        PartBackorderCreateRequestDTO request = PartBackorderCreateRequestDTO.builder()
                .items(List.of(PartBackorderItemRequestDTO.builder().partNumber("PT-000001").quantity(1).build()))
                .build();

        assertThrows(IllegalArgumentException.class, () ->
                backorderService.createJobCardBackorder(null, request));
    }

    @Test
    @DisplayName("createJobCardBackorder - Fallback ngày giao hàng (+7 ngày) khi OEM mock không khả dụng")
    void createJobCardBackorder_FallbackDeliveryDate_WhenOemOffline() {
        PartBackorderCreateRequestDTO request = PartBackorderCreateRequestDTO.builder()
                .items(List.of(PartBackorderItemRequestDTO.builder().partNumber("PT-000001").quantity(1).build()))
                .build();

        when(partRepository.findByPartNumberIn(List.of("PT-000001"))).thenReturn(List.of(samplePart));
        when(oemFactoryClient.placeOrder(any())).thenReturn(null); // OEM offline
        when(purchaseOrderRepository.save(any(PartPurchaseOrder.class))).thenAnswer(invocation -> {
            PartPurchaseOrder po = invocation.getArgument(0);
            po.setPoId(UUID.randomUUID());
            return po;
        });
        when(partRepository.findAllById(anyCollection())).thenReturn(List.of(samplePart));

        PartBackorderResponseDTO response = backorderService.createJobCardBackorder(sampleJobCardId, request);

        assertNotNull(response);
        assertNotNull(response.getExpectedDeliveryDate());
        assertEquals(LocalDate.now().plusDays(7), response.getExpectedDeliveryDate());
    }

    @Test
    @DisplayName("getJobCardBackorders - Trả về danh sách đơn theo Job Card")
    void getJobCardBackorders_Success() {
        PartPurchaseOrder po = PartPurchaseOrder.builder()
                .poId(UUID.randomUUID())
                .poNumber("BO-001")
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .build();
        po.addItem(PartPOItem.builder()
                .poItemId(1)
                .partId(samplePartId)
                .quantityOrdered(4)
                .quantityReceived(0)
                .targetJobCardId(sampleJobCardId)
                .build());

        when(purchaseOrderRepository.findByJobCardId(sampleJobCardId)).thenReturn(List.of(po));
        when(partRepository.findAllById(anyCollection())).thenReturn(List.of(samplePart));

        List<PartBackorderResponseDTO> result = backorderService.getJobCardBackorders(sampleJobCardId);

        assertEquals(1, result.size());
        assertEquals("BO-001", result.get(0).getPoNumber());
    }

    @Test
    @DisplayName("getBackorderById - Ném ResourceNotFoundException khi không tìm thấy đơn")
    void getBackorderById_NotFound() {
        UUID poId = UUID.randomUUID();
        when(purchaseOrderRepository.findById(poId)).thenReturn(Optional.empty());

        assertThrows(ResourceNotFoundException.class, () ->
                backorderService.getBackorderById(poId));
    }
}
