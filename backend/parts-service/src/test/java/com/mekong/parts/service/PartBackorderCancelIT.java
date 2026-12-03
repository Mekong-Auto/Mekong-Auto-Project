package com.mekong.parts.service;

import com.mekong.parts.PartsServiceApplication;
import com.mekong.parts.common.exception.PartBackorderConflictException;
import com.mekong.parts.dto.PartPurchaseOrderStatus;
import com.mekong.parts.dto.backorder.PartBackorderCancelRequestDTO;
import com.mekong.parts.dto.backorder.PartBackorderCreateRequestDTO;
import com.mekong.parts.dto.backorder.PartBackorderItemRequestDTO;
import com.mekong.parts.dto.backorder.PartBackorderReceiveItemRequestDTO;
import com.mekong.parts.dto.backorder.PartBackorderReceiveRequestDTO;
import com.mekong.parts.dto.backorder.PartBackorderResponseDTO;
import com.mekong.parts.entity.Part;
import com.mekong.parts.entity.PartInventory;
import com.mekong.parts.entity.PartPurchaseOrder;
import com.mekong.parts.repository.PartInventoryRepository;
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

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest(classes = PartsServiceApplication.class)
@DisplayName("Integration Test: Hủy đơn Backorder (Case B) trên PostgreSQL 17 Thật")
class PartBackorderCancelIT {

    @Autowired
    private PartBackorderService backorderService;

    @Autowired
    private PartPurchaseOrderRepository purchaseOrderRepository;

    @Autowired
    private PartRepository partRepository;

    @Autowired
    private PartInventoryRepository partInventoryRepository;

    private Part testPart;

    @BeforeEach
    void setUp() {
        String code = "PT-BOC-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        testPart = partRepository.saveAndFlush(Part.builder()
                .partNumber(code)
                .partName("Lọc gió động cơ Test Cancel")
                .unit("Cái")
                .unitCost(new BigDecimal("250000.00"))
                .retailPrice(new BigDecimal("400000.00"))
                .minSafetyStock(5)
                .warrantyMonths(12)
                .build());

        partInventoryRepository.saveAndFlush(PartInventory.builder()
                .partId(testPart.getPartId())
                .quantityOnHand(0)
                .quantityReserved(0)
                .warehouseLocation("KHO-BO-CANCEL")
                .build());
    }

    @Test
    @DisplayName("Hủy đơn Backorder -> Lưu CANCELLED vào PostgreSQL, Idempotent & chặn nhận kho")
    void cancelBackorder_OrderedFactory_PersistsAndBlocksReceive() {
        UUID jobCardId = UUID.randomUUID();
        PartBackorderResponseDTO created = backorderService.createJobCardBackorder(
                jobCardId,
                PartBackorderCreateRequestDTO.builder()
                        .requestId(UUID.randomUUID())
                        .expectedDeliveryDate(LocalDate.now().plusDays(5))
                        .items(List.of(PartBackorderItemRequestDTO.builder()
                                .partNumber(testPart.getPartNumber())
                                .quantity(3)
                                .build()))
                        .build()
        );

        PartBackorderResponseDTO cancelled = backorderService.cancelBackorder(
                created.getPoId(),
                new PartBackorderCancelRequestDTO("Khách hàng đổi ý hủy sửa chữa", UUID.randomUUID())
        );

        assertThat(cancelled.getOrderStatus()).isEqualTo(PartPurchaseOrderStatus.CANCELLED);
        assertThat(cancelled.getCancelledAt()).isNotNull();
        assertThat(cancelled.getCancelReason()).isEqualTo("Khách hàng đổi ý hủy sửa chữa");

        PartPurchaseOrder persisted = purchaseOrderRepository.findById(created.getPoId()).orElseThrow();
        assertThat(persisted.getOrderStatus()).isEqualTo(PartPurchaseOrderStatus.CANCELLED);
        assertThat(persisted.getCancelledAt()).isNotNull();
        assertThat(persisted.getCancelReason()).isEqualTo("Khách hàng đổi ý hủy sửa chữa");

        // Idempotent replay
        PartBackorderResponseDTO replay = backorderService.cancelBackorder(
                created.getPoId(),
                new PartBackorderCancelRequestDTO("Lý do khác", UUID.randomUUID())
        );
        assertThat(replay.getOrderStatus()).isEqualTo(PartPurchaseOrderStatus.CANCELLED);
        assertThat(replay.getCancelReason()).isEqualTo("Khách hàng đổi ý hủy sửa chữa");

        // Không cho nhận hàng sau khi đã hủy
        assertThatThrownBy(() -> backorderService.receiveBackorder(
                created.getPoId(),
                PartBackorderReceiveRequestDTO.builder()
                        .requestId(UUID.randomUUID())
                        .items(List.of(PartBackorderReceiveItemRequestDTO.builder()
                                .partNumber(testPart.getPartNumber())
                                .quantity(1)
                                .unitCost(new BigDecimal("250000.00"))
                                .build()))
                        .build()
        )).isInstanceOf(PartBackorderConflictException.class);
    }

    @Test
    @DisplayName("Từ chối hủy (409 Conflict) khi đơn Backorder đã nhận một phần (IN_TRANSIT)")
    void cancelBackorder_InTransit_ThrowsConflictAndKeepsStatus() {
        UUID jobCardId = UUID.randomUUID();
        PartBackorderResponseDTO created = backorderService.createJobCardBackorder(
                jobCardId,
                PartBackorderCreateRequestDTO.builder()
                        .requestId(UUID.randomUUID())
                        .expectedDeliveryDate(LocalDate.now().plusDays(5))
                        .items(List.of(PartBackorderItemRequestDTO.builder()
                                .partNumber(testPart.getPartNumber())
                                .quantity(5)
                                .build()))
                        .build()
        );

        // Nếu OEM Mock không chạy ở test profile khiến status là DRAFT, cập nhật lên ORDERED_FACTORY để nhận 1 phần
        PartPurchaseOrder po = purchaseOrderRepository.findById(created.getPoId()).orElseThrow();
        if (po.getOrderStatus() == PartPurchaseOrderStatus.DRAFT) {
            po.setOrderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY);
            purchaseOrderRepository.saveAndFlush(po);
        }

        // Nhận 2/5 -> chuyển IN_TRANSIT
        backorderService.receiveBackorder(
                created.getPoId(),
                PartBackorderReceiveRequestDTO.builder()
                        .requestId(UUID.randomUUID())
                        .items(List.of(PartBackorderReceiveItemRequestDTO.builder()
                                .partNumber(testPart.getPartNumber())
                                .quantity(2)
                                .unitCost(new BigDecimal("250000.00"))
                                .build()))
                        .build()
        );

        assertThatThrownBy(() -> backorderService.cancelBackorder(
                created.getPoId(),
                new PartBackorderCancelRequestDTO("Thử hủy khi đang giao", UUID.randomUUID())
        )).isInstanceOf(PartBackorderConflictException.class);

        PartPurchaseOrder afterAttempt = purchaseOrderRepository.findById(created.getPoId()).orElseThrow();
        assertThat(afterAttempt.getOrderStatus()).isEqualTo(PartPurchaseOrderStatus.IN_TRANSIT);
        assertThat(afterAttempt.getCancelledAt()).isNull();
    }
}
