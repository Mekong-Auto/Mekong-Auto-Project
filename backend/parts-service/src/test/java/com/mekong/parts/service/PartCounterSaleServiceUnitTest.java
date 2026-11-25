package com.mekong.parts.service;

import com.mekong.parts.common.exception.PartCounterSaleConflictException;
import com.mekong.parts.common.exception.ResourceNotFoundException;
import com.mekong.parts.dto.PartCommercialStatus;
import com.mekong.parts.dto.countersale.CounterSaleItemRequestDTO;
import com.mekong.parts.dto.countersale.CounterSalePreviewRequestDTO;
import com.mekong.parts.dto.countersale.CounterSalePreviewResponseDTO;
import com.mekong.parts.dto.countersale.CounterSaleResponseDTO;
import com.mekong.parts.dto.countersale.CreateCounterSaleRequestDTO;
import com.mekong.parts.entity.Part;
import com.mekong.parts.entity.PartCounterSale;
import com.mekong.parts.entity.PartCounterSaleItem;
import com.mekong.parts.entity.PartInventory;
import com.mekong.parts.repository.PartCounterSaleItemRepository;
import com.mekong.parts.repository.PartCounterSaleRepository;
import com.mekong.parts.repository.PartInventoryRepository;
import com.mekong.parts.repository.PartRepository;
import com.mekong.parts.repository.PartStockTransactionRepository;
import com.mekong.parts.service.impl.PartCounterSaleServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@DisplayName("Unit Test: Nghiệp vụ Bán phụ tùng tại quầy (POS Counter Sales)")
class PartCounterSaleServiceUnitTest {

    @Mock
    private PartRepository partRepository;

    @Mock
    private PartInventoryRepository partInventoryRepository;

    @Mock
    private PartStockTransactionRepository partStockTransactionRepository;

    @Mock
    private PartCounterSaleRepository partCounterSaleRepository;

    @Mock
    private PartCounterSaleItemRepository partCounterSaleItemRepository;

    @InjectMocks
    private PartCounterSaleServiceImpl counterSaleService;

    private UUID partId1;
    private UUID partId2;
    private UUID staffId;
    private UUID customerId;
    private Part part1;
    private Part part2;
    private PartInventory inventory1;
    private PartInventory inventory2;

    @BeforeEach
    void setUp() {
        partId1 = UUID.fromString("00000000-0000-0000-0000-000000000001");
        partId2 = UUID.fromString("00000000-0000-0000-0000-000000000002");
        staffId = UUID.randomUUID();
        customerId = UUID.randomUUID();

        part1 = Part.builder()
                .partId(partId1)
                .partNumber("04152-YZZA6")
                .partName("Lọc nhớt Toyota Altis")
                .unit("Cái")
                .unitCost(new BigDecimal("150000.00"))
                .retailPrice(new BigDecimal("220000.00"))
                .minSafetyStock(5)
                .build();

        part2 = Part.builder()
                .partId(partId2)
                .partNumber("17801-0M020")
                .partName("Lọc gió động cơ Vios")
                .unit("Cái")
                .unitCost(new BigDecimal("200000.00"))
                .retailPrice(new BigDecimal("350000.00"))
                .minSafetyStock(10)
                .build();

        inventory1 = PartInventory.builder()
                .inventoryId(1)
                .partId(partId1)
                .warehouseLocation("KHO-A1")
                .quantityOnHand(20)
                .quantityReserved(5)
                .quantityAvailable(15)
                .build();

        inventory2 = PartInventory.builder()
                .inventoryId(2)
                .partId(partId2)
                .warehouseLocation("KHO-B2")
                .quantityOnHand(30)
                .quantityReserved(10)
                .quantityAvailable(20)
                .build();
    }

    @Test
    @DisplayName("1. Bán một phụ tùng hợp lệ: Trừ on_hand đúng, không đổi reserved, tính tiền chính xác")
    void testCreateSale_SinglePart_Success() {
        when(partRepository.findByIdForUpdate(partId1)).thenReturn(Optional.of(part1));
        when(partInventoryRepository.findByPartIdForUpdate(partId1)).thenReturn(Optional.of(inventory1));
        when(partCounterSaleRepository.save(any(PartCounterSale.class))).thenAnswer(invocation -> {
            PartCounterSale s = invocation.getArgument(0);
            s.setSaleId(UUID.randomUUID());
            return s;
        });

        CreateCounterSaleRequestDTO request = CreateCounterSaleRequestDTO.builder()
                .warehouseStaffId(staffId)
                .customerId(customerId)
                .items(List.of(new CounterSaleItemRequestDTO(partId1, 3)))
                .build();

        CounterSaleResponseDTO response = counterSaleService.createSale(request);

        assertNotNull(response);
        assertNotNull(response.getSaleId());
        assertEquals(new BigDecimal("660000.00"), response.getTotalAmount()); // 3 * 220,000
        assertEquals(1, response.getItems().size());
        assertEquals("04152-YZZA6", response.getItems().get(0).getPartNumber());
        assertEquals(3, response.getItems().get(0).getQuantity());

        // Kiểm tra biến động tồn kho
        assertEquals(17, inventory1.getQuantityOnHand()); // 20 - 3 = 17
        assertEquals(5, inventory1.getQuantityReserved());  // Không thay đổi
        verify(partInventoryRepository).save(inventory1);
        verify(partStockTransactionRepository).saveAll(any());
    }

    @Test
    @DisplayName("2. Bán nhiều phụ tùng hợp lệ: Kiểm tra tính all-or-nothing và tổng tiền phiếu")
    void testCreateSale_MultipleParts_Success() {
        when(partRepository.findByIdForUpdate(partId1)).thenReturn(Optional.of(part1));
        when(partInventoryRepository.findByPartIdForUpdate(partId1)).thenReturn(Optional.of(inventory1));
        when(partRepository.findByIdForUpdate(partId2)).thenReturn(Optional.of(part2));
        when(partInventoryRepository.findByPartIdForUpdate(partId2)).thenReturn(Optional.of(inventory2));
        when(partCounterSaleRepository.save(any(PartCounterSale.class))).thenAnswer(inv -> inv.getArgument(0));

        CreateCounterSaleRequestDTO request = CreateCounterSaleRequestDTO.builder()
                .warehouseStaffId(staffId)
                .items(List.of(
                        new CounterSaleItemRequestDTO(partId1, 2),
                        new CounterSaleItemRequestDTO(partId2, 3)
                ))
                .build();

        CounterSaleResponseDTO response = counterSaleService.createSale(request);

        assertNotNull(response);
        // Total: (2 * 220,000) + (3 * 350,000) = 440,000 + 1,050,000 = 1,490,000
        assertEquals(new BigDecimal("1490000.00"), response.getTotalAmount());
        assertEquals(18, inventory1.getQuantityOnHand());
        assertEquals(27, inventory2.getQuantityOnHand());
    }

    @Test
    @DisplayName("3. Từ chối khi danh sách items rỗng")
    void testCreateSale_EmptyItems_ThrowsException() {
        CreateCounterSaleRequestDTO request = CreateCounterSaleRequestDTO.builder()
                .warehouseStaffId(staffId)
                .items(Collections.emptyList())
                .build();

        assertThrows(IllegalArgumentException.class, () -> counterSaleService.createSale(request));
    }

    @Test
    @DisplayName("4. Từ chối khi số lượng bán bằng 0")
    void testCreateSale_ZeroQuantity_ThrowsException() {
        CreateCounterSaleRequestDTO request = CreateCounterSaleRequestDTO.builder()
                .warehouseStaffId(staffId)
                .items(List.of(new CounterSaleItemRequestDTO(partId1, 0)))
                .build();

        assertThrows(IllegalArgumentException.class, () -> counterSaleService.createSale(request));
    }

    @Test
    @DisplayName("5. Từ chối khi số lượng bán âm")
    void testCreateSale_NegativeQuantity_ThrowsException() {
        CreateCounterSaleRequestDTO request = CreateCounterSaleRequestDTO.builder()
                .warehouseStaffId(staffId)
                .items(List.of(new CounterSaleItemRequestDTO(partId1, -5)))
                .build();

        assertThrows(IllegalArgumentException.class, () -> counterSaleService.createSale(request));
    }

    @Test
    @DisplayName("6. Từ chối khi partId bị trùng lặp trong cùng một request")
    void testCreateSale_DuplicatePartId_ThrowsException() {
        CreateCounterSaleRequestDTO request = CreateCounterSaleRequestDTO.builder()
                .warehouseStaffId(staffId)
                .items(List.of(
                        new CounterSaleItemRequestDTO(partId1, 2),
                        new CounterSaleItemRequestDTO(partId1, 3)
                ))
                .build();

        assertThrows(IllegalArgumentException.class, () -> counterSaleService.createSale(request));
    }

    @Test
    @DisplayName("7. Từ chối khi phụ tùng không tồn tại trong danh mục")
    void testCreateSale_PartNotFound_ThrowsException() {
        UUID nonExistentId = UUID.randomUUID();
        when(partRepository.findByIdForUpdate(nonExistentId)).thenReturn(Optional.empty());

        CreateCounterSaleRequestDTO request = CreateCounterSaleRequestDTO.builder()
                .warehouseStaffId(staffId)
                .items(List.of(new CounterSaleItemRequestDTO(nonExistentId, 1)))
                .build();

        assertThrows(ResourceNotFoundException.class, () -> counterSaleService.createSale(request));
    }

    @Test
    @DisplayName("8. Từ chối khi phụ tùng chưa được khởi tạo bản ghi trong part_inventory")
    void testCreateSale_InventoryNotFound_ThrowsException() {
        when(partRepository.findByIdForUpdate(partId1)).thenReturn(Optional.of(part1));
        when(partInventoryRepository.findByPartIdForUpdate(partId1)).thenReturn(Optional.empty());

        CreateCounterSaleRequestDTO request = CreateCounterSaleRequestDTO.builder()
                .warehouseStaffId(staffId)
                .items(List.of(new CounterSaleItemRequestDTO(partId1, 1)))
                .build();

        assertThrows(IllegalStateException.class, () -> counterSaleService.createSale(request));
    }

    @Test
    @DisplayName("9. Từ chối khi số lượng bán vượt quá tồn khả dụng (quantityAvailable = onHand - reserved)")
    void testCreateSale_ExceedsAvailableStock_ThrowsConflict() {
        // onHand=20, reserved=5 => available=15. Yêu cầu mua 16
        when(partRepository.findByIdForUpdate(partId1)).thenReturn(Optional.of(part1));
        when(partInventoryRepository.findByPartIdForUpdate(partId1)).thenReturn(Optional.of(inventory1));

        CreateCounterSaleRequestDTO request = CreateCounterSaleRequestDTO.builder()
                .warehouseStaffId(staffId)
                .items(List.of(new CounterSaleItemRequestDTO(partId1, 16)))
                .build();

        PartCounterSaleConflictException ex = assertThrows(PartCounterSaleConflictException.class,
                () -> counterSaleService.createSale(request));
        assertTrue(ex.getMessage().contains("không đủ tồn khả dụng"));
        assertEquals(20, inventory1.getQuantityOnHand()); // Không bị trừ
    }

    @Test
    @DisplayName("10. Từ chối khi tồn khả dụng bằng 0")
    void testCreateSale_ZeroAvailableStock_ThrowsConflict() {
        inventory1.setQuantityOnHand(5);
        inventory1.setQuantityReserved(5); // available = 0
        when(partRepository.findByIdForUpdate(partId1)).thenReturn(Optional.of(part1));
        when(partInventoryRepository.findByPartIdForUpdate(partId1)).thenReturn(Optional.of(inventory1));

        CreateCounterSaleRequestDTO request = CreateCounterSaleRequestDTO.builder()
                .warehouseStaffId(staffId)
                .items(List.of(new CounterSaleItemRequestDTO(partId1, 1)))
                .build();

        assertThrows(PartCounterSaleConflictException.class, () -> counterSaleService.createSale(request));
    }

    @Test
    @DisplayName("11. Client không thể ghi đè đơn giá: Từ chối nếu đơn giá truyền vào sai lệch giá niêm yết (409 Conflict)")
    void testCreateSale_PriceMismatch_ThrowsException() {
        when(partRepository.findByIdForUpdate(partId1)).thenReturn(Optional.of(part1));
        when(partInventoryRepository.findByPartIdForUpdate(partId1)).thenReturn(Optional.of(inventory1));

        CreateCounterSaleRequestDTO request = CreateCounterSaleRequestDTO.builder()
                .warehouseStaffId(staffId)
                .items(List.of(new CounterSaleItemRequestDTO(partId1, 1, new BigDecimal("100000.00")))) // Niêm yết: 220000
                .build();

        PartCounterSaleConflictException ex = assertThrows(PartCounterSaleConflictException.class,
                () -> counterSaleService.createSale(request));
        assertTrue(ex.getMessage().contains("thay đổi kể từ khi xem trước"));
    }

    @Test
    @DisplayName("11b. Tổng tiền vượt quá giới hạn tối đa DECIMAL(14,2) ném IllegalArgumentException")
    void testCreateSale_TotalAmountOverflow_ThrowsException() {
        Part expensivePart = Part.builder()
                .partId(partId1)
                .partNumber("PART-EXP-01")
                .partName("Động cơ V8 Siêu xe")
                .unit("Cái")
                .unitCost(new BigDecimal("900000000000.00"))
                .retailPrice(new BigDecimal("999999999999.00"))
                .status(PartCommercialStatus.ACTIVE)
                .build();

        when(partRepository.findByIdForUpdate(partId1)).thenReturn(Optional.of(expensivePart));
        when(partInventoryRepository.findByPartIdForUpdate(partId1)).thenReturn(Optional.of(inventory1));

        CreateCounterSaleRequestDTO request = CreateCounterSaleRequestDTO.builder()
                .warehouseStaffId(staffId)
                .items(List.of(new CounterSaleItemRequestDTO(partId1, 2))) // 2 * 999 tỷ > 999,999,999,999.99
                .build();

        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class,
                () -> counterSaleService.createSale(request));
        assertTrue(ex.getMessage().contains("vượt quá giới hạn tối đa"));
    }

    @Test
    @DisplayName("12. Backend tự động lấy giá niêm yết từ Catalog khi client không truyền unitPrice")
    void testCreateSale_NullUnitPrice_UsesCatalogRetailPrice() {
        when(partRepository.findByIdForUpdate(partId1)).thenReturn(Optional.of(part1));
        when(partInventoryRepository.findByPartIdForUpdate(partId1)).thenReturn(Optional.of(inventory1));
        when(partCounterSaleRepository.save(any(PartCounterSale.class))).thenAnswer(inv -> inv.getArgument(0));

        CreateCounterSaleRequestDTO request = CreateCounterSaleRequestDTO.builder()
                .warehouseStaffId(staffId)
                .items(List.of(new CounterSaleItemRequestDTO(partId1, 2, null)))
                .build();

        CounterSaleResponseDTO response = counterSaleService.createSale(request);
        assertEquals(new BigDecimal("440000.00"), response.getTotalAmount());
        assertEquals(new BigDecimal("220000.00"), response.getItems().get(0).getUnitPrice());
    }

    @Test
    @DisplayName("13. Kiểm tra khóa bi quan được thực thi theo thứ tự partId tăng dần để triệt tiêu Deadlock")
    void testCreateSale_LockOrderingAscending() {
        // Gửi items theo thứ tự [partId2, partId1] (với partId2 > partId1)
        when(partRepository.findByIdForUpdate(any(UUID.class))).thenAnswer(inv -> {
            UUID id = inv.getArgument(0);
            return Optional.of(id.equals(partId1) ? part1 : part2);
        });
        when(partInventoryRepository.findByPartIdForUpdate(any(UUID.class))).thenAnswer(inv -> {
            UUID id = inv.getArgument(0);
            return Optional.of(id.equals(partId1) ? inventory1 : inventory2);
        });
        when(partCounterSaleRepository.save(any(PartCounterSale.class))).thenAnswer(inv -> inv.getArgument(0));

        CreateCounterSaleRequestDTO request = CreateCounterSaleRequestDTO.builder()
                .warehouseStaffId(staffId)
                .items(List.of(
                        new CounterSaleItemRequestDTO(partId2, 1),
                        new CounterSaleItemRequestDTO(partId1, 1)
                ))
                .build();

        counterSaleService.createSale(request);

        // Xác minh thứ tự gọi: partId1 (nhỏ hơn) phải được lock trước partId2
        var inOrder = inOrder(partRepository, partInventoryRepository);
        inOrder.verify(partRepository).findByIdForUpdate(partId1);
        inOrder.verify(partInventoryRepository).findByPartIdForUpdate(partId1);
        inOrder.verify(partRepository).findByIdForUpdate(partId2);
        inOrder.verify(partInventoryRepository).findByPartIdForUpdate(partId2);
    }

    @Test
    @DisplayName("14. Preview giỏ hàng: Không trừ kho, không thay đổi DB")
    void testPreviewSale_Success() {
        when(partRepository.findById(partId1)).thenReturn(Optional.of(part1));
        when(partInventoryRepository.findByPartId(partId1)).thenReturn(Optional.of(inventory1));

        CounterSalePreviewRequestDTO request = CounterSalePreviewRequestDTO.builder()
                .items(List.of(new CounterSaleItemRequestDTO(partId1, 3)))
                .build();

        CounterSalePreviewResponseDTO preview = counterSaleService.previewSale(request);

        assertNotNull(preview);
        assertTrue(preview.isAllAvailable());
        assertEquals(new BigDecimal("660000.00"), preview.getTotalAmount());
        assertEquals(1, preview.getItems().size());
        assertEquals(15, preview.getItems().get(0).getQuantityAvailable());
        assertEquals(0, preview.getItems().get(0).getShortageQuantity());

        // Kiểm tra không có thao tác ghi DB nào được gọi
        verify(partInventoryRepository, never()).save(any());
        verify(partCounterSaleRepository, never()).save(any());
        verify(partStockTransactionRepository, never()).saveAll(any());
    }

    @Test
    @DisplayName("15. Preview giỏ hàng: Cảnh báo thiếu hàng khi vượt tồn khả dụng")
    void testPreviewSale_ShortageDetected() {
        when(partRepository.findById(partId1)).thenReturn(Optional.of(part1));
        when(partInventoryRepository.findByPartId(partId1)).thenReturn(Optional.of(inventory1)); // available=15

        CounterSalePreviewRequestDTO request = CounterSalePreviewRequestDTO.builder()
                .items(List.of(new CounterSaleItemRequestDTO(partId1, 18)))
                .build();

        CounterSalePreviewResponseDTO preview = counterSaleService.previewSale(request);

        assertNotNull(preview);
        assertFalse(preview.isAllAvailable());
        assertEquals(3, preview.getItems().get(0).getShortageQuantity()); // 18 - 15 = 3
    }

    @Test
    @DisplayName("16. Idempotency: Gửi lại cùng requestId và cùng payload trả về kết quả cũ mà không trừ kho lần hai")
    void testCreateSale_IdempotentReplay_Success() {
        String requestId = "REQ-POS-20261125-001";
        PartCounterSale existingSale = PartCounterSale.builder()
                .saleId(UUID.randomUUID())
                .saleNumber("POS-EXISTING-01")
                .warehouseStaffId(staffId)
                .customerId(customerId)
                .totalAmount(new BigDecimal("660000.00"))
                .createdAt(LocalDateTime.now())
                .items(List.of(PartCounterSaleItem.builder()
                        .partId(partId1)
                        .quantity(3)
                        .unitPrice(new BigDecimal("220000.00"))
                        .totalPrice(new BigDecimal("660000.00"))
                        .build()))
                .build();

        when(partCounterSaleRepository.findBySaleNumber(anyString())).thenReturn(Optional.of(existingSale));

        CreateCounterSaleRequestDTO request = CreateCounterSaleRequestDTO.builder()
                .requestId(requestId)
                .warehouseStaffId(staffId)
                .customerId(customerId)
                .items(List.of(new CounterSaleItemRequestDTO(partId1, 3)))
                .build();

        CounterSaleResponseDTO response = counterSaleService.createSale(request);

        assertNotNull(response);
        assertEquals(existingSale.getSaleId(), response.getSaleId());
        // Đảm bảo không trừ kho lại
        verify(partInventoryRepository, never()).findByPartIdForUpdate(any());
        verify(partInventoryRepository, never()).save(any());
    }

    @Test
    @DisplayName("17. Idempotency: Gửi lại cùng requestId nhưng payload khác ném lỗi xung đột HTTP 409")
    void testCreateSale_SameRequestIdDifferentPayload_ThrowsConflict() {
        String requestId = "REQ-POS-20261125-001";
        PartCounterSale existingSale = PartCounterSale.builder()
                .saleId(UUID.randomUUID())
                .saleNumber("POS-EXISTING-01")
                .warehouseStaffId(staffId)
                .customerId(customerId)
                .totalAmount(new BigDecimal("660000.00"))
                .createdAt(LocalDateTime.now())
                .items(List.of(PartCounterSaleItem.builder()
                        .partId(partId1)
                        .quantity(3)
                        .unitPrice(new BigDecimal("220000.00"))
                        .totalPrice(new BigDecimal("660000.00"))
                        .build()))
                .build();

        when(partCounterSaleRepository.findBySaleNumber(anyString())).thenReturn(Optional.of(existingSale));

        // Request mới có số lượng = 5 khác với 3
        CreateCounterSaleRequestDTO request = CreateCounterSaleRequestDTO.builder()
                .requestId(requestId)
                .warehouseStaffId(staffId)
                .customerId(customerId)
                .items(List.of(new CounterSaleItemRequestDTO(partId1, 5)))
                .build();

        PartCounterSaleConflictException ex = assertThrows(PartCounterSaleConflictException.class,
                () -> counterSaleService.createSale(request));
        assertTrue(ex.getMessage().contains("nội dung khác"));
    }

    @Test
    @DisplayName("18. Khách vãng lai: Tạo phiếu bán thành công khi customerId là NULL")
    void testCreateSale_WalkInCustomer_NullCustomerId_Success() {
        when(partRepository.findByIdForUpdate(partId1)).thenReturn(Optional.of(part1));
        when(partInventoryRepository.findByPartIdForUpdate(partId1)).thenReturn(Optional.of(inventory1));
        when(partCounterSaleRepository.save(any(PartCounterSale.class))).thenAnswer(inv -> inv.getArgument(0));

        CreateCounterSaleRequestDTO request = CreateCounterSaleRequestDTO.builder()
                .warehouseStaffId(staffId)
                .customerId(null) // Khách vãng lai
                .items(List.of(new CounterSaleItemRequestDTO(partId1, 1)))
                .build();

        CounterSaleResponseDTO response = counterSaleService.createSale(request);
        assertNotNull(response);
        assertNull(response.getCustomerId());
    }

    @Test
    @DisplayName("19. Tra cứu chi tiết phiếu bán: Thành công khi tồn tại")
    void testGetSaleById_Success() {
        UUID saleId = UUID.randomUUID();
        PartCounterSale sale = PartCounterSale.builder()
                .saleId(saleId)
                .saleNumber("POS-20261125-0001")
                .warehouseStaffId(staffId)
                .totalAmount(new BigDecimal("220000.00"))
                .createdAt(LocalDateTime.now())
                .items(List.of(PartCounterSaleItem.builder()
                        .partId(partId1)
                        .quantity(1)
                        .unitPrice(new BigDecimal("220000.00"))
                        .totalPrice(new BigDecimal("220000.00"))
                        .build()))
                .build();

        when(partCounterSaleRepository.findById(saleId)).thenReturn(Optional.of(sale));
        when(partRepository.findById(partId1)).thenReturn(Optional.of(part1));

        CounterSaleResponseDTO response = counterSaleService.getSaleById(saleId);
        assertNotNull(response);
        assertEquals(saleId, response.getSaleId());
        assertEquals("POS-20261125-0001", response.getSaleNumber());
    }

    @Test
    @DisplayName("20. Tra cứu chi tiết phiếu bán: Ném 404 khi không tồn tại")
    void testGetSaleById_NotFound_ThrowsException() {
        UUID nonExistentId = UUID.randomUUID();
        when(partCounterSaleRepository.findById(nonExistentId)).thenReturn(Optional.empty());

        assertThrows(ResourceNotFoundException.class, () -> counterSaleService.getSaleById(nonExistentId));
    }
}
