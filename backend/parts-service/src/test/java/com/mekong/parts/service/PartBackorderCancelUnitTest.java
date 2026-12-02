package com.mekong.parts.service;

import com.mekong.parts.client.OemFactoryClient;
import com.mekong.parts.common.exception.PartBackorderConflictException;
import com.mekong.parts.common.exception.ResourceNotFoundException;
import com.mekong.parts.dto.PartPurchaseOrderStatus;
import com.mekong.parts.dto.backorder.PartBackorderCancelRequestDTO;
import com.mekong.parts.dto.backorder.PartBackorderReceiveItemRequestDTO;
import com.mekong.parts.dto.backorder.PartBackorderReceiveRequestDTO;
import com.mekong.parts.dto.backorder.PartBackorderResponseDTO;
import com.mekong.parts.entity.Part;
import com.mekong.parts.entity.PartPOItem;
import com.mekong.parts.entity.PartPurchaseOrder;
import com.mekong.parts.repository.JobCardPartRepository;
import com.mekong.parts.repository.PartInventoryRepository;
import com.mekong.parts.repository.PartPOItemRepository;
import com.mekong.parts.repository.PartPurchaseOrderRepository;
import com.mekong.parts.repository.PartRepository;
import com.mekong.parts.repository.PartReservationItemRepository;
import com.mekong.parts.repository.PartReservationRepository;
import com.mekong.parts.repository.PartStockTransactionRepository;
import com.mekong.parts.service.impl.PartBackorderServiceImpl;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("Unit Test: Nghiệp vụ Hủy đơn Backorder (Case B - Trước khi hàng về)")
class PartBackorderCancelUnitTest {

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
    private EntityManager entityManager;
    @Mock
    private JobCardPartRepository jobCardPartRepository;
    @Mock
    private PartReservationRepository partReservationRepository;
    @Mock
    private PartReservationItemRepository partReservationItemRepository;

    private PartBackorderServiceImpl backorderService;

    private UUID poId;
    private UUID partId;
    private UUID jobCardId;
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
                entityManager,
                jobCardPartRepository,
                partReservationRepository,
                partReservationItemRepository
        );

        poId = UUID.randomUUID();
        partId = UUID.randomUUID();
        jobCardId = UUID.randomUUID();

        samplePart = new Part();
        samplePart.setPartId(partId);
        samplePart.setPartNumber("PT-BO-001");
        samplePart.setPartName("Cảm biến ABS");
    }

    private PartPurchaseOrder buildBackorder(PartPurchaseOrderStatus status, boolean withJobCard) {
        PartPOItem item = PartPOItem.builder()
                .poItemId(1)
                .partId(partId)
                .quantityOrdered(4)
                .quantityReceived(status == PartPurchaseOrderStatus.IN_TRANSIT ? 1 : (status == PartPurchaseOrderStatus.RECEIVED ? 4 : 0))
                .targetJobCardId(withJobCard ? jobCardId : null)
                .build();

        PartPurchaseOrder po = PartPurchaseOrder.builder()
                .poId(poId)
                .poNumber("BO-20261203-001")
                .createdBy(UUID.randomUUID())
                .orderStatus(status)
                .createdAt(LocalDateTime.now().minusHours(2))
                .items(List.of(item))
                .build();
        item.setPurchaseOrder(po);
        return po;
    }

    @Test
    @DisplayName("Hủy Backorder ở trạng thái ORDERED_FACTORY thành công -> CANCELLED, lưu lý do & thời điểm hủy")
    void cancelBackorder_OrderedFactory_Success() {
        PartPurchaseOrder po = buildBackorder(PartPurchaseOrderStatus.ORDERED_FACTORY, true);
        when(purchaseOrderRepository.findByIdForUpdate(poId)).thenReturn(Optional.of(po));
        when(purchaseOrderRepository.save(any(PartPurchaseOrder.class))).thenAnswer(inv -> inv.getArgument(0));
        when(partRepository.findAllById(any())).thenReturn(List.of(samplePart));

        PartBackorderResponseDTO res = backorderService.cancelBackorder(
                poId,
                new PartBackorderCancelRequestDTO("  Khách hủy lệnh sửa chữa  ", UUID.randomUUID())
        );

        assertThat(res.getOrderStatus()).isEqualTo(PartPurchaseOrderStatus.CANCELLED);
        assertThat(res.getCancelledAt()).isNotNull();
        assertThat(res.getCancelReason()).isEqualTo("Khách hủy lệnh sửa chữa");
        assertThat(res.getTargetJobCardId()).isEqualTo(jobCardId);
        verify(purchaseOrderRepository).save(po);
    }

    @Test
    @DisplayName("Hủy Backorder ở trạng thái DRAFT với request null vẫn thành công")
    void cancelBackorder_DraftWithNullRequest_Success() {
        PartPurchaseOrder po = buildBackorder(PartPurchaseOrderStatus.DRAFT, true);
        when(purchaseOrderRepository.findByIdForUpdate(poId)).thenReturn(Optional.of(po));
        when(purchaseOrderRepository.save(any(PartPurchaseOrder.class))).thenAnswer(inv -> inv.getArgument(0));
        when(partRepository.findAllById(any())).thenReturn(List.of(samplePart));

        PartBackorderResponseDTO res = backorderService.cancelBackorder(poId, null);

        assertThat(res.getOrderStatus()).isEqualTo(PartPurchaseOrderStatus.CANCELLED);
        assertThat(res.getCancelledAt()).isNotNull();
        assertThat(res.getCancelReason()).isNull();
        verify(purchaseOrderRepository).save(po);
    }

    @Test
    @DisplayName("Gọi hủy lại đơn đã CANCELLED -> Idempotent, không ghi đè dữ liệu cũ")
    void cancelBackorder_AlreadyCancelled_Idempotent() {
        PartPurchaseOrder po = buildBackorder(PartPurchaseOrderStatus.CANCELLED, true);
        LocalDateTime originalCancelledAt = LocalDateTime.now().minusMinutes(30);
        po.setCancelledAt(originalCancelledAt);
        po.setCancelReason("Lý do ban đầu");

        when(purchaseOrderRepository.findByIdForUpdate(poId)).thenReturn(Optional.of(po));
        when(partRepository.findAllById(any())).thenReturn(List.of(samplePart));

        PartBackorderResponseDTO res = backorderService.cancelBackorder(
                poId,
                new PartBackorderCancelRequestDTO("Lý do mới", UUID.randomUUID())
        );

        assertThat(res.getOrderStatus()).isEqualTo(PartPurchaseOrderStatus.CANCELLED);
        assertThat(res.getCancelledAt()).isEqualTo(originalCancelledAt);
        assertThat(res.getCancelReason()).isEqualTo("Lý do ban đầu");
        verify(purchaseOrderRepository, never()).save(any());
    }

    @Test
    @DisplayName("Từ chối 409 Conflict khi hủy đơn Backorder đang ở trạng thái IN_TRANSIT")
    void cancelBackorder_InTransit_ThrowsConflict() {
        PartPurchaseOrder po = buildBackorder(PartPurchaseOrderStatus.IN_TRANSIT, true);
        when(purchaseOrderRepository.findByIdForUpdate(poId)).thenReturn(Optional.of(po));

        assertThatThrownBy(() -> backorderService.cancelBackorder(poId, null))
                .isInstanceOf(PartBackorderConflictException.class)
                .hasMessageContaining("IN_TRANSIT");
        verify(purchaseOrderRepository, never()).save(any());
    }

    @Test
    @DisplayName("Từ chối 409 Conflict khi hủy đơn Backorder đã ở trạng thái RECEIVED")
    void cancelBackorder_Received_ThrowsConflict() {
        PartPurchaseOrder po = buildBackorder(PartPurchaseOrderStatus.RECEIVED, true);
        when(purchaseOrderRepository.findByIdForUpdate(poId)).thenReturn(Optional.of(po));

        assertThatThrownBy(() -> backorderService.cancelBackorder(poId, null))
                .isInstanceOf(PartBackorderConflictException.class)
                .hasMessageContaining("RECEIVED");
        verify(purchaseOrderRepository, never()).save(any());
    }

    @Test
    @DisplayName("Từ chối 409 Conflict nếu PO là đơn nhập kho thường (không phải Backorder)")
    void cancelBackorder_NonBackorderPO_ThrowsConflict() {
        PartPurchaseOrder po = buildBackorder(PartPurchaseOrderStatus.ORDERED_FACTORY, false);
        po.setPoNumber("PO-20261203-001");
        when(purchaseOrderRepository.findByIdForUpdate(poId)).thenReturn(Optional.of(po));

        assertThatThrownBy(() -> backorderService.cancelBackorder(poId, null))
                .isInstanceOf(PartBackorderConflictException.class)
                .hasMessageContaining("không phải Backorder");
    }

    @Test
    @DisplayName("Ném ResourceNotFoundException (404) nếu không tìm thấy poId")
    void cancelBackorder_NotFound_ThrowsResourceNotFound() {
        when(purchaseOrderRepository.findByIdForUpdate(poId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> backorderService.cancelBackorder(poId, null))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    @DisplayName("Từ chối nhận hàng (409 Conflict) nếu đơn Backorder đã ở trạng thái CANCELLED")
    void receiveBackorder_CancelledPO_ThrowsConflict() {
        PartPurchaseOrder po = buildBackorder(PartPurchaseOrderStatus.CANCELLED, true);
        when(purchaseOrderRepository.findByIdForUpdate(poId)).thenReturn(Optional.of(po));

        PartBackorderReceiveRequestDTO receiveReq = PartBackorderReceiveRequestDTO.builder()
                .items(List.of(PartBackorderReceiveItemRequestDTO.builder()
                        .partNumber("PT-BO-001")
                        .quantity(1)
                        .unitCost(new BigDecimal("100000"))
                        .build()))
                .build();

        assertThatThrownBy(() -> backorderService.receiveBackorder(poId, receiveReq))
                .isInstanceOf(PartBackorderConflictException.class)
                .hasMessageContaining("CANCELLED");
    }
}
