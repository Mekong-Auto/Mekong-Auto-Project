package com.mekong.parts.service;

import com.mekong.parts.common.exception.PartCustomerOrderConflictException;
import com.mekong.parts.dto.PartCommercialStatus;
import com.mekong.parts.dto.customerorder.CancelCustomerPartOrderRequestDTO;
import com.mekong.parts.dto.customerorder.CreateCustomerPartOrderRequestDTO;
import com.mekong.parts.dto.customerorder.CustomerPartOrderResponseDTO;
import com.mekong.parts.dto.customerorder.CustomerPartOrderStatus;
import com.mekong.parts.dto.customerorder.CustomerPartOrderType;
import com.mekong.parts.dto.customerorder.UpdateCustomerPartOrderRequestDTO;
import com.mekong.parts.entity.Part;
import com.mekong.parts.entity.PartCustomerOrder;
import com.mekong.parts.entity.PartInventory;
import com.mekong.parts.repository.PartCustomerOrderRepository;
import com.mekong.parts.repository.PartInventoryRepository;
import com.mekong.parts.repository.PartRepository;
import com.mekong.parts.service.impl.PartCustomerOrderServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("Unit Test: PartCustomerOrderServiceImpl")
class PartCustomerOrderServiceUnitTest {

    @Mock
    private PartCustomerOrderRepository customerOrderRepository;

    @Mock
    private PartRepository partRepository;

    @Mock
    private PartInventoryRepository partInventoryRepository;

    @InjectMocks
    private PartCustomerOrderServiceImpl service;

    private UUID customerId;
    private UUID otherCustomerId;
    private UUID partId;
    private Part activePart;
    private PartInventory inventory;

    @BeforeEach
    void setUp() {
        customerId = UUID.fromString("11111111-1111-4111-8111-111111111201");
        otherCustomerId = UUID.fromString("22222222-2222-4222-8222-222222222202");
        partId = UUID.fromString("757ace36-a22f-48e9-bcfd-dc42b092e9c8");

        activePart = new Part(
                partId,
                "PT-000001",
                "[Corolla Cross] Bộ má phanh trước chính hãng - Akebono",
                "Bộ",
                new BigDecimal("1350000.00"),
                new BigDecimal("1850000.00"),
                (short) 12,
                10,
                PartCommercialStatus.ACTIVE
        );

        inventory = new PartInventory(1, partId, "KHO-A-01-K1", 20, 2, 18);
    }

    @Test
    @DisplayName("1. Tạo đơn hẹn lắp đặt hợp lệ -> tính đúng đơn giá thật và trả PENDING")
    void createServiceOrder_Success() {
        LocalDate tomorrow = LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")).plusDays(1);
        CreateCustomerPartOrderRequestDTO req = new CreateCustomerPartOrderRequestDTO();
        req.setPartId(partId);
        req.setQuantity(2);
        req.setOrderType(CustomerPartOrderType.SERVICE);
        req.setContactName("Nguyễn Văn An");
        req.setContactPhone("0908 111 222");
        req.setVehicleInfo("Camry 60A-123.45");
        req.setAppointmentDate(tomorrow);
        req.setNotes("Gắn buổi sáng");

        when(partRepository.findById(partId)).thenReturn(Optional.of(activePart));
        when(partInventoryRepository.findByPartId(partId)).thenReturn(Optional.of(inventory));
        when(customerOrderRepository.save(any(PartCustomerOrder.class))).thenAnswer(inv -> {
            PartCustomerOrder saved = inv.getArgument(0);
            saved.setOrderId(UUID.randomUUID());
            return saved;
        });

        CustomerPartOrderResponseDTO res = service.createOrder(customerId, req);

        assertThat(res.getOrderNumber()).startsWith("PTORD-");
        assertThat(res.getCustomerId()).isEqualTo(customerId);
        assertThat(res.getContactPhone()).isEqualTo("0908111222");
        assertThat(res.getUnitPrice()).isEqualByComparingTo("1850000.00");
        assertThat(res.getTotalAmount()).isEqualByComparingTo("3700000.00");
        assertThat(res.getStatus()).isEqualTo(CustomerPartOrderStatus.PENDING);
        assertThat(res.getAppointmentDate()).isEqualTo(tomorrow);
    }

    @Test
    @DisplayName("2. Chặn đặt khi số lượng vượt quá tồn kho khả dụng")
    void createOrder_ExceedsStock_ThrowsConflict() {
        CreateCustomerPartOrderRequestDTO req = new CreateCustomerPartOrderRequestDTO();
        req.setPartId(partId);
        req.setQuantity(25);
        req.setOrderType(CustomerPartOrderType.PICKUP);
        req.setContactName("Nguyễn Văn An");
        req.setContactPhone("0908111222");
        req.setVehicleInfo("Camry 60A-123.45");

        when(partRepository.findById(partId)).thenReturn(Optional.of(activePart));
        when(partInventoryRepository.findByPartId(partId)).thenReturn(Optional.of(inventory));

        assertThatThrownBy(() -> service.createOrder(customerId, req))
                .isInstanceOf(PartCustomerOrderConflictException.class)
                .hasMessageContaining("vượt quá tồn kho khả dụng");
    }

    @Test
    @DisplayName("3. Cập nhật thông tin lịch hẹn thành công cho chủ đơn đang PENDING")
    void updateOrder_Success() {
        UUID orderId = UUID.randomUUID();
        LocalDate nextWeek = LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")).plusDays(7);

        PartCustomerOrder existing = new PartCustomerOrder();
        existing.setOrderId(orderId);
        existing.setOrderNumber("PTORD-20261207-ABC123");
        existing.setCustomerId(customerId);
        existing.setPartId(partId);
        existing.setPartNumber("PT-000001");
        existing.setPartName(activePart.getPartName());
        existing.setUnitPrice(activePart.getRetailPrice());
        existing.setQuantity(1);
        existing.setOrderType(CustomerPartOrderType.SERVICE);
        existing.setContactName("Nguyễn Văn An");
        existing.setContactPhone("0908111222");
        existing.setVehicleInfo("Camry 60A-123.45");
        existing.setAppointmentDate(nextWeek.minusDays(2));
        existing.setStatus(CustomerPartOrderStatus.PENDING);
        existing.setCreatedAt(LocalDateTime.now());
        existing.setUpdatedAt(LocalDateTime.now());

        UpdateCustomerPartOrderRequestDTO req = new UpdateCustomerPartOrderRequestDTO();
        req.setQuantity(3);
        req.setOrderType(CustomerPartOrderType.SERVICE);
        req.setContactName("Trần Thị Bình");
        req.setContactPhone("0912 345 678");
        req.setVehicleInfo("Vios 51H-999.88");
        req.setAppointmentDate(nextWeek);
        req.setNotes("Đổi người mang xe");

        when(customerOrderRepository.findById(orderId)).thenReturn(Optional.of(existing));
        when(partRepository.findById(partId)).thenReturn(Optional.of(activePart));
        when(partInventoryRepository.findByPartId(partId)).thenReturn(Optional.of(inventory));
        when(customerOrderRepository.save(any(PartCustomerOrder.class))).thenAnswer(inv -> inv.getArgument(0));

        CustomerPartOrderResponseDTO updated = service.updateOrder(customerId, orderId, req);

        assertThat(updated.getContactName()).isEqualTo("Trần Thị Bình");
        assertThat(updated.getContactPhone()).isEqualTo("0912345678");
        assertThat(updated.getQuantity()).isEqualTo(3);
        assertThat(updated.getTotalAmount()).isEqualByComparingTo("5550000.00");
        assertThat(updated.getVehicleInfo()).isEqualTo("Vios 51H-999.88");
        assertThat(updated.getAppointmentDate()).isEqualTo(nextWeek);
    }

    @Test
    @DisplayName("4. Chặn tài khoản khác sửa/huỷ đơn (AccessDeniedException)")
    void cancelOrder_WrongOwner_ThrowsAccessDenied() {
        UUID orderId = UUID.randomUUID();
        PartCustomerOrder existing = new PartCustomerOrder();
        existing.setOrderId(orderId);
        existing.setCustomerId(customerId);
        existing.setStatus(CustomerPartOrderStatus.PENDING);

        when(customerOrderRepository.findById(orderId)).thenReturn(Optional.of(existing));

        CancelCustomerPartOrderRequestDTO req = new CancelCustomerPartOrderRequestDTO();
        req.setCancelReason("Đổi lịch");

        assertThatThrownBy(() -> service.cancelOrder(otherCustomerId, orderId, req))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    @DisplayName("5. Huỷ đơn thành công và chặn huỷ lần 2 (409 Conflict)")
    void cancelOrder_SuccessAndRejectSecondCancel() {
        UUID orderId = UUID.randomUUID();
        PartCustomerOrder existing = new PartCustomerOrder();
        existing.setOrderId(orderId);
        existing.setOrderNumber("PTORD-20261207-XYZ999");
        existing.setCustomerId(customerId);
        existing.setPartId(partId);
        existing.setPartNumber("PT-000001");
        existing.setPartName(activePart.getPartName());
        existing.setUnitPrice(activePart.getRetailPrice());
        existing.setQuantity(1);
        existing.setOrderType(CustomerPartOrderType.PICKUP);
        existing.setContactName("Nguyễn Văn An");
        existing.setContactPhone("0908111222");
        existing.setVehicleInfo("Camry 60A-123.45");
        existing.setStatus(CustomerPartOrderStatus.CONFIRMED);
        existing.setCreatedAt(LocalDateTime.now());
        existing.setUpdatedAt(LocalDateTime.now());

        when(customerOrderRepository.findById(orderId)).thenReturn(Optional.of(existing));
        when(customerOrderRepository.save(any(PartCustomerOrder.class))).thenAnswer(inv -> inv.getArgument(0));

        CancelCustomerPartOrderRequestDTO req = new CancelCustomerPartOrderRequestDTO();
        req.setCancelReason("Bận công tác");

        CustomerPartOrderResponseDTO cancelled = service.cancelOrder(customerId, orderId, req);
        assertThat(cancelled.getStatus()).isEqualTo(CustomerPartOrderStatus.CANCELLED);
        assertThat(cancelled.getCancelReason()).isEqualTo("Bận công tác");

        assertThatThrownBy(() -> service.cancelOrder(customerId, orderId, req))
                .isInstanceOf(PartCustomerOrderConflictException.class)
                .hasMessageContaining("đã được huỷ trước đó");
    }

    @Test
    @DisplayName("6. Nhân viên xác nhận và hoàn tất lịch hẹn thành công")
    void staffConfirmAndCompleteOrder_Success() {
        UUID orderId = UUID.randomUUID();
        PartCustomerOrder existing = new PartCustomerOrder();
        existing.setOrderId(orderId);
        existing.setOrderNumber("PTORD-20261207-STF001");
        existing.setCustomerId(customerId);
        existing.setPartId(partId);
        existing.setPartNumber("PT-000001");
        existing.setPartName(activePart.getPartName());
        existing.setUnitPrice(activePart.getRetailPrice());
        existing.setQuantity(1);
        existing.setOrderType(CustomerPartOrderType.SERVICE);
        existing.setContactName("Nguyễn Văn An");
        existing.setContactPhone("0908111222");
        existing.setVehicleInfo("Camry 60A-123.45");
        existing.setStatus(CustomerPartOrderStatus.PENDING);
        existing.setCreatedAt(LocalDateTime.now());
        existing.setUpdatedAt(LocalDateTime.now());

        when(customerOrderRepository.findById(orderId)).thenReturn(Optional.of(existing));
        when(customerOrderRepository.save(any(PartCustomerOrder.class))).thenAnswer(inv -> inv.getArgument(0));

        CustomerPartOrderResponseDTO confirmed = service.confirmOrder(orderId);
        assertThat(confirmed.getStatus()).isEqualTo(CustomerPartOrderStatus.CONFIRMED);

        CustomerPartOrderResponseDTO completed = service.completeOrder(orderId);
        assertThat(completed.getStatus()).isEqualTo(CustomerPartOrderStatus.COMPLETED);

        assertThatThrownBy(() -> service.confirmOrder(orderId))
                .isInstanceOf(PartCustomerOrderConflictException.class);
    }
}
