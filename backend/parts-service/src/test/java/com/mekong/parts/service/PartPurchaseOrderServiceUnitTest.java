package com.mekong.parts.service;

import com.mekong.parts.client.OemFactoryClient;
import com.mekong.parts.common.exception.PartPurchaseOrderConflictException;
import com.mekong.parts.common.exception.ResourceNotFoundException;
import com.mekong.parts.dto.PartPurchaseOrderStatus;
import com.mekong.parts.dto.oem.OemPartsOrderResponseDTO;
import com.mekong.parts.dto.po.PartPurchaseOrderCreateRequestDTO;
import com.mekong.parts.dto.po.PartPurchaseOrderItemRequestDTO;
import com.mekong.parts.dto.po.PartPurchaseOrderResponseDTO;
import com.mekong.parts.entity.Part;
import com.mekong.parts.entity.PartPOItem;
import com.mekong.parts.entity.PartPurchaseOrder;
import com.mekong.parts.repository.PartPOItemRepository;
import com.mekong.parts.repository.PartPurchaseOrderRepository;
import com.mekong.parts.repository.PartRepository;
import com.mekong.parts.service.impl.PartPurchaseOrderServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Collections;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anySet;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("Unit Test: PartPurchaseOrderServiceImpl (Tách Biệt Mockito)")
class PartPurchaseOrderServiceUnitTest {

    @Mock
    private PartPurchaseOrderRepository purchaseOrderRepository;

    @Mock
    private PartPOItemRepository poItemRepository;

    @Mock
    private PartRepository partRepository;

    @Mock
    private OemFactoryClient oemFactoryClient;

    @InjectMocks
    private PartPurchaseOrderServiceImpl purchaseOrderService;

    private Part testPart1;
    private Part testPart2;

    @BeforeEach
    void setUp() {
        testPart1 = Part.builder()
                .partId(UUID.randomUUID())
                .partNumber("PT-000001")
                .partName("Bộ má phanh trước Corolla Cross")
                .unit("Bộ")
                .unitCost(new BigDecimal("1350000.00"))
                .retailPrice(new BigDecimal("1850000.00"))
                .minSafetyStock(10)
                .build();

        testPart2 = Part.builder()
                .partId(UUID.randomUUID())
                .partNumber("PT-000002")
                .partName("Lọc dầu động cơ Camry")
                .unit("Cái")
                .unitCost(new BigDecimal("220000.00"))
                .retailPrice(new BigDecimal("350000.00"))
                .minSafetyStock(15)
                .build();
    }

    @Test
    @DisplayName("Tạo PO thành công khi OEM xác nhận (CONFIRMED): Trạng thái ORDERED_FACTORY, poNumber bắt đầu bằng PO-, targetJobCardId là null")
    void createPurchaseOrder_Success_OemConfirmed() {
        UUID requestId = UUID.randomUUID();
        PartPurchaseOrderCreateRequestDTO request = PartPurchaseOrderCreateRequestDTO.builder()
                .requestId(requestId)
                .notes("Đơn đặt hàng bổ sung kho đại lý")
                .items(List.of(
                        PartPurchaseOrderItemRequestDTO.builder().partNumber("PT-000001").quantity(30).build(),
                        PartPurchaseOrderItemRequestDTO.builder().partNumber("PT-000002").quantity(20).build()
                ))
                .build();

        when(partRepository.findByPartNumberIn(anyList()))
                .thenReturn(List.of(testPart1, testPart2));
        when(purchaseOrderRepository.findByPoNumber(anyString()))
                .thenReturn(Optional.empty());

        OemPartsOrderResponseDTO oemResponse = new OemPartsOrderResponseDTO(
                "PO-OEM-2026-9999",
                "CONFIRMED",
                "2026-12-05",
                "Đã ghi nhận đơn"
        );
        when(oemFactoryClient.placeOrder(any()))
                .thenReturn(oemResponse);

        when(purchaseOrderRepository.save(any(PartPurchaseOrder.class)))
                .thenAnswer(invocation -> {
                    PartPurchaseOrder po = invocation.getArgument(0);
                    return PartPurchaseOrder.builder()
                            .poId(UUID.randomUUID())
                            .poNumber(po.getPoNumber())
                            .createdBy(po.getCreatedBy())
                            .orderStatus(po.getOrderStatus())
                            .expectedDeliveryDate(po.getExpectedDeliveryDate())
                            .createdAt(po.getCreatedAt())
                            .items(po.getItems())
                            .build();
                });

        PartPurchaseOrderResponseDTO response = purchaseOrderService.createPurchaseOrder(request);

        assertThat(response).isNotNull();
        assertThat(response.getPoNumber()).startsWith("PO-");
        assertThat(response.getOrderStatus()).isEqualTo(PartPurchaseOrderStatus.ORDERED_FACTORY);
        assertThat(response.getExpectedDeliveryDate()).isEqualTo(LocalDate.of(2026, 12, 5));
        assertThat(response.getTotalItems()).isEqualTo(2);
        assertThat(response.getTotalQuantityOrdered()).isEqualTo(50);
        assertThat(response.getTotalQuantityReceived()).isZero();

        verify(oemFactoryClient).placeOrder(any());
        verify(purchaseOrderRepository).save(any(PartPurchaseOrder.class));
    }

    @Test
    @DisplayName("Tạo PO khi OEM Offline/Timeout: Đơn vẫn được lưu an toàn với trạng thái DRAFT và expectedDeliveryDate = null")
    void createPurchaseOrder_OemOffline_SetsDraftStatus() {
        PartPurchaseOrderCreateRequestDTO request = PartPurchaseOrderCreateRequestDTO.builder()
                .items(List.of(
                        PartPurchaseOrderItemRequestDTO.builder().partNumber("PT-000001").quantity(10).build()
                ))
                .build();

        when(partRepository.findByPartNumberIn(anyList()))
                .thenReturn(List.of(testPart1));
        when(oemFactoryClient.placeOrder(any()))
                .thenReturn(null); // OEM offline

        when(purchaseOrderRepository.save(any(PartPurchaseOrder.class)))
                .thenAnswer(invocation -> {
                    PartPurchaseOrder po = invocation.getArgument(0);
                    return PartPurchaseOrder.builder()
                            .poId(UUID.randomUUID())
                            .poNumber(po.getPoNumber())
                            .orderStatus(po.getOrderStatus())
                            .createdAt(po.getCreatedAt())
                            .items(po.getItems())
                            .build();
                });

        PartPurchaseOrderResponseDTO response = purchaseOrderService.createPurchaseOrder(request);

        assertThat(response).isNotNull();
        assertThat(response.getOrderStatus()).isEqualTo(PartPurchaseOrderStatus.DRAFT);
        assertThat(response.getExpectedDeliveryDate()).isNull();
    }

    @Test
    @DisplayName("Ném ResourceNotFoundException khi có mã phụ tùng không tồn tại trong danh mục")
    void createPurchaseOrder_PartNotFound_ThrowsResourceNotFoundException() {
        PartPurchaseOrderCreateRequestDTO request = PartPurchaseOrderCreateRequestDTO.builder()
                .items(List.of(
                        PartPurchaseOrderItemRequestDTO.builder().partNumber("PT-NOT-FOUND").quantity(5).build()
                ))
                .build();

        when(partRepository.findByPartNumberIn(anyList()))
                .thenReturn(Collections.emptyList());

        assertThatThrownBy(() -> purchaseOrderService.createPurchaseOrder(request))
                .isInstanceOf(ResourceNotFoundException.class)
                .hasMessageContaining("Mã phụ tùng không tồn tại trong danh mục: PT-NOT-FOUND");

        verify(oemFactoryClient, never()).placeOrder(any());
        verify(purchaseOrderRepository, never()).save(any());
    }

    @Test
    @DisplayName("Ném IllegalArgumentException khi danh sách items rỗng hoặc null")
    void createPurchaseOrder_EmptyItems_ThrowsIllegalArgumentException() {
        PartPurchaseOrderCreateRequestDTO request = PartPurchaseOrderCreateRequestDTO.builder()
                .items(Collections.emptyList())
                .build();

        assertThatThrownBy(() -> purchaseOrderService.createPurchaseOrder(request))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Danh sách phụ tùng cần đặt hàng không được để trống");
    }

    @Test
    @DisplayName("Idempotency Exact Match: Gửi lại cùng requestId và payload -> Trả về đơn cũ mà KHÔNG gọi sang OEM lần 2")
    void createPurchaseOrder_IdempotentRetry_ExactMatch_DoesNotCallOemAgain() {
        UUID requestId = UUID.randomUUID();
        PartPurchaseOrderCreateRequestDTO request = PartPurchaseOrderCreateRequestDTO.builder()
                .requestId(requestId)
                .items(List.of(
                        PartPurchaseOrderItemRequestDTO.builder().partNumber("PT-000001").quantity(15).build()
                ))
                .build();

        when(partRepository.findByPartNumberIn(anyList()))
                .thenReturn(List.of(testPart1));

        PartPurchaseOrder existingPo = PartPurchaseOrder.builder()
                .poId(UUID.randomUUID())
                .poNumber("PO-EXISTING-1234567890")
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .createdAt(LocalDateTime.now())
                .build();
        PartPOItem item = PartPOItem.builder()
                .poItemId(1)
                .partId(testPart1.getPartId())
                .quantityOrdered(15)
                .quantityReceived(0)
                .targetJobCardId(null)
                .build();
        existingPo.addItem(item);

        when(purchaseOrderRepository.findByPoNumber(anyString()))
                .thenReturn(Optional.of(existingPo));

        PartPurchaseOrderResponseDTO response = purchaseOrderService.createPurchaseOrder(request);

        assertThat(response).isNotNull();
        assertThat(response.getPoId()).isEqualTo(existingPo.getPoId());
        assertThat(response.getPoNumber()).isEqualTo(existingPo.getPoNumber());

        // KHÔNG được gọi lại OEM
        verify(oemFactoryClient, never()).placeOrder(any());
        // KHÔNG được save bản ghi mới
        verify(purchaseOrderRepository, never()).save(any());
    }

    @Test
    @DisplayName("Idempotency Payload Mismatch: Gửi lại cùng requestId nhưng khác số lượng -> Trả về HTTP 409 Conflict")
    void createPurchaseOrder_IdempotentRetry_QuantityMismatch_ThrowsConflict() {
        UUID requestId = UUID.randomUUID();
        PartPurchaseOrderCreateRequestDTO request = PartPurchaseOrderCreateRequestDTO.builder()
                .requestId(requestId)
                .items(List.of(
                        PartPurchaseOrderItemRequestDTO.builder().partNumber("PT-000001").quantity(25).build() // Request mới: 25
                ))
                .build();

        when(partRepository.findByPartNumberIn(anyList()))
                .thenReturn(List.of(testPart1));

        PartPurchaseOrder existingPo = PartPurchaseOrder.builder()
                .poId(UUID.randomUUID())
                .poNumber("PO-EXISTING-1234567890")
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .createdAt(LocalDateTime.now())
                .build();
        PartPOItem item = PartPOItem.builder()
                .poItemId(1)
                .partId(testPart1.getPartId())
                .quantityOrdered(15) // Đơn cũ: 15
                .targetJobCardId(null)
                .build();
        existingPo.addItem(item);

        when(purchaseOrderRepository.findByPoNumber(anyString()))
                .thenReturn(Optional.of(existingPo));

        assertThatThrownBy(() -> purchaseOrderService.createPurchaseOrder(request))
                .isInstanceOf(PartPurchaseOrderConflictException.class)
                .hasMessageContaining("Payload Mismatch");

        verify(oemFactoryClient, never()).placeOrder(any());
    }

    @Test
    @DisplayName("Idempotency Conflict: Gửi lại requestId nhưng đơn cũ là Backorder (có targetJobCardId) -> Trả về 409 Conflict")
    void createPurchaseOrder_IdempotentRetry_ExistingIsBackorder_ThrowsConflict() {
        UUID requestId = UUID.randomUUID();
        PartPurchaseOrderCreateRequestDTO request = PartPurchaseOrderCreateRequestDTO.builder()
                .requestId(requestId)
                .items(List.of(
                        PartPurchaseOrderItemRequestDTO.builder().partNumber("PT-000001").quantity(15).build()
                ))
                .build();

        when(partRepository.findByPartNumberIn(anyList()))
                .thenReturn(List.of(testPart1));

        PartPurchaseOrder existingPo = PartPurchaseOrder.builder()
                .poId(UUID.randomUUID())
                .poNumber("PO-EXISTING-1234567890")
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .createdAt(LocalDateTime.now())
                .build();
        PartPOItem backorderItem = PartPOItem.builder()
                .poItemId(1)
                .partId(testPart1.getPartId())
                .quantityOrdered(15)
                .targetJobCardId(UUID.randomUUID()) // Đơn cũ gắn với Job Card
                .build();
        existingPo.addItem(backorderItem);

        when(purchaseOrderRepository.findByPoNumber(anyString()))
                .thenReturn(Optional.of(existingPo));

        assertThatThrownBy(() -> purchaseOrderService.createPurchaseOrder(request))
                .isInstanceOf(PartPurchaseOrderConflictException.class)
                .hasMessageContaining("thuộc về Đơn đặt bù xe xưởng (Backorder)");
    }

    @Test
    @DisplayName("getPurchaseOrders: Phân trang và lọc theo trạng thái, khoảng ngày -> Ánh xạ DTO chính xác")
    void getPurchaseOrders_WithFilterAndPagination_Success() {
        LocalDate fromDate = LocalDate.of(2026, 11, 1);
        LocalDate toDate = LocalDate.of(2026, 11, 15);
        Pageable pageable = PageRequest.of(0, 10);

        PartPurchaseOrder po = PartPurchaseOrder.builder()
                .poId(UUID.randomUUID())
                .poNumber("PO-TEST-00000000000000000001")
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .createdAt(LocalDateTime.of(2026, 11, 5, 10, 0))
                .build();
        PartPOItem item = PartPOItem.builder()
                .poItemId(1)
                .partId(testPart1.getPartId())
                .quantityOrdered(20)
                .quantityReceived(5)
                .targetJobCardId(null)
                .build();
        po.addItem(item);

        Page<PartPurchaseOrder> mockPage = new PageImpl<>(List.of(po), pageable, 1);

        when(purchaseOrderRepository.findStockReplenishmentOrders(
                eq(PartPurchaseOrderStatus.ORDERED_FACTORY),
                eq(fromDate.atStartOfDay()),
                eq(toDate.plusDays(1).atStartOfDay()),
                eq(pageable)
        )).thenReturn(mockPage);

        when(partRepository.findAllById(anySet())).thenReturn(List.of(testPart1));

        Page<PartPurchaseOrderResponseDTO> result = purchaseOrderService.getPurchaseOrders(
                PartPurchaseOrderStatus.ORDERED_FACTORY, fromDate, toDate, pageable);

        assertThat(result).isNotNull();
        assertThat(result.getTotalElements()).isEqualTo(1);
        PartPurchaseOrderResponseDTO dto = result.getContent().get(0);
        assertThat(dto.getPoNumber()).isEqualTo("PO-TEST-00000000000000000001");
        assertThat(dto.getOrderStatus()).isEqualTo(PartPurchaseOrderStatus.ORDERED_FACTORY);
        assertThat(dto.getTotalQuantityOrdered()).isEqualTo(20);
        assertThat(dto.getTotalQuantityReceived()).isEqualTo(5);
        assertThat(dto.getItems()).hasSize(1);
        assertThat(dto.getItems().get(0).getQuantityPending()).isEqualTo(15);
        assertThat(dto.getItems().get(0).getPartNumber()).isEqualTo("PT-000001");
    }

    @Test
    @DisplayName("getPurchaseOrders: Khi fromDate và toDate là null -> Truyền null cho startDateTime và endDateTime")
    void getPurchaseOrders_NullDates_PassedCorrectly() {
        Pageable pageable = PageRequest.of(0, 20);
        Page<PartPurchaseOrder> emptyPage = new PageImpl<>(Collections.emptyList(), pageable, 0);

        when(purchaseOrderRepository.findStockReplenishmentOrders(
                eq(null), eq(null), eq(null), eq(pageable)
        )).thenReturn(emptyPage);

        Page<PartPurchaseOrderResponseDTO> result = purchaseOrderService.getPurchaseOrders(null, null, null, pageable);

        assertThat(result).isNotNull();
        assertThat(result.getTotalElements()).isZero();
        verify(purchaseOrderRepository).findStockReplenishmentOrders(null, null, null, pageable);
    }

    @Test
    @DisplayName("getPurchaseOrderById: Tìm thấy đơn -> Trả về chi tiết và tính toán quantityPending đúng")
    void getPurchaseOrderById_Success() {
        UUID poId = UUID.randomUUID();
        PartPurchaseOrder po = PartPurchaseOrder.builder()
                .poId(poId)
                .poNumber("PO-DETAIL-00000000000000000002")
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .createdAt(LocalDateTime.now())
                .build();
        PartPOItem item1 = PartPOItem.builder()
                .poItemId(1)
                .partId(testPart1.getPartId())
                .quantityOrdered(50)
                .quantityReceived(20)
                .build();
        PartPOItem item2 = PartPOItem.builder()
                .poItemId(2)
                .partId(testPart2.getPartId())
                .quantityOrdered(30)
                .quantityReceived(30)
                .build();
        po.addItem(item1);
        po.addItem(item2);

        when(purchaseOrderRepository.findStockReplenishmentOrderById(poId)).thenReturn(Optional.of(po));
        when(partRepository.findAllById(anySet())).thenReturn(List.of(testPart1, testPart2));

        PartPurchaseOrderResponseDTO result = purchaseOrderService.getPurchaseOrderById(poId);

        assertThat(result).isNotNull();
        assertThat(result.getPoId()).isEqualTo(poId);
        assertThat(result.getTotalItems()).isEqualTo(2);
        assertThat(result.getTotalQuantityOrdered()).isEqualTo(80);
        assertThat(result.getTotalQuantityReceived()).isEqualTo(50);
        assertThat(result.getItems()).hasSize(2);
        assertThat(result.getItems().get(0).getQuantityPending()).isEqualTo(30);
        assertThat(result.getItems().get(1).getQuantityPending()).isEqualTo(0);
    }

    @Test
    @DisplayName("getPurchaseOrderById: Không tìm thấy đơn hoặc là đơn Backorder -> Bắn ResourceNotFoundException (404)")
    void getPurchaseOrderById_NotFoundOrBackorder_ThrowsNotFound() {
        UUID poId = UUID.randomUUID();
        when(purchaseOrderRepository.findStockReplenishmentOrderById(poId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> purchaseOrderService.getPurchaseOrderById(poId))
                .isInstanceOf(ResourceNotFoundException.class)
                .hasMessageContaining("Không tìm thấy đơn mua hàng OEM bổ sung kho với poId: " + poId);
    }

    @Test
    @DisplayName("getPurchaseOrderById: Truyền poId null -> Bắn IllegalArgumentException")
    void getPurchaseOrderById_NullPoId_ThrowsIllegalArgument() {
        assertThatThrownBy(() -> purchaseOrderService.getPurchaseOrderById(null))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Mã đơn mua hàng poId không được để trống");
    }
}
