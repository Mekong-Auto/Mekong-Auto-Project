package com.mekong.parts.service;

import com.mekong.parts.common.exception.ResourceNotFoundException;
import com.mekong.parts.dto.StockInboundRequestDTO;
import com.mekong.parts.dto.StockInboundResponseDTO;
import com.mekong.parts.entity.Part;
import com.mekong.parts.entity.PartInventory;
import com.mekong.parts.repository.PartInventoryRepository;
import com.mekong.parts.repository.PartRepository;
import com.mekong.parts.service.impl.StockInboundServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@DisplayName("Unit Test: Nghiệp vụ StockInboundService (Preview & Locking Protection)")
class StockInboundServiceUnitTest {

    @Mock
    private PartRepository partRepository;

    @Mock
    private PartInventoryRepository partInventoryRepository;

    private StockInboundService stockInboundService;

    private UUID samplePartId;
    private Part samplePart;
    private PartInventory sampleInventory;

    @BeforeEach
    void setUp() {
        stockInboundService = new StockInboundServiceImpl(partRepository, partInventoryRepository);
        samplePartId = UUID.randomUUID();

        samplePart = Part.builder()
                .partId(samplePartId)
                .partNumber("PT-MOCK-001")
                .partName("[Camry] Má phanh chính hãng")
                .unit("Bộ")
                .unitCost(new BigDecimal("1000000.00"))
                .retailPrice(new BigDecimal("1500000.00"))
                .warrantyMonths((short) 12)
                .minSafetyStock(5)
                .build();

        sampleInventory = PartInventory.builder()
                .inventoryId(101)
                .partId(samplePartId)
                .warehouseLocation("KHO-A1-01")
                .quantityOnHand(10)
                .quantityReserved(2)
                .quantityAvailable(8)
                .build();
    }

    @Test
    @DisplayName("previewStockInbound: Trả về kết quả mô phỏng tính toán chính xác")
    void testPreviewStockInbound_Success() {
        when(partRepository.findById(samplePartId)).thenReturn(Optional.of(samplePart));
        when(partInventoryRepository.findByPartId(samplePartId)).thenReturn(Optional.of(sampleInventory));

        // Nhập thêm 10 cái @ 1,200,000.00đ
        // Tồn cũ: 10 cái @ 1,000,000.00đ
        // Dự kiến: Tổng 20 cái, tồn khả dụng = 20 - 2 = 18 cái, giá vốn mới = 1,100,000.00đ
        StockInboundRequestDTO request = StockInboundRequestDTO.builder()
                .quantity(10)
                .unitCost(new BigDecimal("1200000.00"))
                .warehouseLocation("KHO-B2-05")
                .build();

        StockInboundResponseDTO response = stockInboundService.previewStockInbound(samplePartId, request);

        assertNotNull(response);
        assertEquals(samplePartId, response.getPartId());
        assertEquals("PT-MOCK-001", response.getPartNumber());
        assertEquals(10, response.getPreviousQuantity());
        assertEquals(10, response.getAddedQuantity());
        assertEquals(20, response.getNewQuantityOnHand());
        assertEquals(18, response.getQuantityAvailable());
        assertEquals(new BigDecimal("1000000.00"), response.getPreviousUnitCost());
        assertEquals(new BigDecimal("1100000.00"), response.getNewUnitCost());
        assertEquals("KHO-B2-05", response.getWarehouseLocation());

        verify(partRepository, times(1)).findById(samplePartId);
        verify(partInventoryRepository, times(1)).findByPartId(samplePartId);
    }

    @Test
    @DisplayName("previewStockInbound: Giữ nguyên vị trí kho cũ khi request không truyền vị trí mới")
    void testPreviewStockInbound_KeepOldLocation() {
        when(partRepository.findById(samplePartId)).thenReturn(Optional.of(samplePart));
        when(partInventoryRepository.findByPartId(samplePartId)).thenReturn(Optional.of(sampleInventory));

        StockInboundRequestDTO request = StockInboundRequestDTO.builder()
                .quantity(5)
                .unitCost(new BigDecimal("1000000.00"))
                .warehouseLocation(null)
                .build();

        StockInboundResponseDTO response = stockInboundService.previewStockInbound(samplePartId, request);

        assertEquals("KHO-A1-01", response.getWarehouseLocation());
    }

    @Test
    @DisplayName("previewStockInbound: Ném ResourceNotFoundException khi phụ tùng không tồn tại")
    void testPreviewStockInbound_PartNotFound() {
        when(partRepository.findById(samplePartId)).thenReturn(Optional.empty());

        StockInboundRequestDTO request = StockInboundRequestDTO.builder()
                .quantity(10)
                .unitCost(new BigDecimal("100000.00"))
                .build();

        assertThrows(ResourceNotFoundException.class, () ->
                stockInboundService.previewStockInbound(samplePartId, request));
    }

    @Test
    @DisplayName("previewStockInbound: Ném IllegalStateException khi phụ tùng chưa có bản ghi part_inventory")
    void testPreviewStockInbound_InventoryNotFound() {
        when(partRepository.findById(samplePartId)).thenReturn(Optional.of(samplePart));
        when(partInventoryRepository.findByPartId(samplePartId)).thenReturn(Optional.empty());

        StockInboundRequestDTO request = StockInboundRequestDTO.builder()
                .quantity(10)
                .unitCost(new BigDecimal("100000.00"))
                .build();

        IllegalStateException ex = assertThrows(IllegalStateException.class, () ->
                stockInboundService.previewStockInbound(samplePartId, request));

        assertTrue(ex.getMessage().contains("chưa có bản ghi tồn kho"));
    }

    @Test
    @DisplayName("importStock: Khóa Part trước -> Khóa PartInventory sau và ném UnsupportedOperationException bảo vệ dữ liệu")
    void testImportStock_LockingOrderAndProtection() {
        when(partRepository.findByIdForUpdate(samplePartId)).thenReturn(Optional.of(samplePart));
        when(partInventoryRepository.findByPartIdForUpdate(samplePartId)).thenReturn(Optional.of(sampleInventory));

        StockInboundRequestDTO request = StockInboundRequestDTO.builder()
                .quantity(5)
                .unitCost(new BigDecimal("1100000.00"))
                .build();

        // Kỳ vọng ném UnsupportedOperationException để ngăn chặn ghi đè dữ liệu thật
        UnsupportedOperationException ex = assertThrows(UnsupportedOperationException.class, () ->
                stockInboundService.importStock(samplePartId, request));

        assertTrue(ex.getMessage().contains("chưa được kích hoạt"));

        // Xác nhận thứ tự khóa bi quan nghiêm ngặt: Part trước -> PartInventory sau
        InOrder inOrder = inOrder(partRepository, partInventoryRepository);
        inOrder.verify(partRepository).findByIdForUpdate(samplePartId);
        inOrder.verify(partInventoryRepository).findByPartIdForUpdate(samplePartId);

        // Đảm bảo TUYỆT ĐỐI không gọi save hoặc saveAndFlush
        verify(partRepository, never()).save(any());
        verify(partInventoryRepository, never()).save(any());
    }

    @Test
    @DisplayName("importStock: Ném ResourceNotFoundException khi phụ tùng không tồn tại trong DB")
    void testImportStock_PartNotFound() {
        when(partRepository.findByIdForUpdate(samplePartId)).thenReturn(Optional.empty());

        StockInboundRequestDTO request = StockInboundRequestDTO.builder()
                .quantity(5)
                .unitCost(new BigDecimal("1100000.00"))
                .build();

        assertThrows(ResourceNotFoundException.class, () ->
                stockInboundService.importStock(samplePartId, request));

        verify(partInventoryRepository, never()).findByPartIdForUpdate(any());
    }

    @Test
    @DisplayName("importStock: Ném IllegalStateException khi phụ tùng chưa có tồn kho")
    void testImportStock_InventoryNotFound() {
        when(partRepository.findByIdForUpdate(samplePartId)).thenReturn(Optional.of(samplePart));
        when(partInventoryRepository.findByPartIdForUpdate(samplePartId)).thenReturn(Optional.empty());

        StockInboundRequestDTO request = StockInboundRequestDTO.builder()
                .quantity(5)
                .unitCost(new BigDecimal("1100000.00"))
                .build();

        assertThrows(IllegalStateException.class, () ->
                stockInboundService.importStock(samplePartId, request));
    }
}
