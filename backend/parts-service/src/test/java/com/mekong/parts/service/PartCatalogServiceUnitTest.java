package com.mekong.parts.service;

import com.mekong.parts.common.exception.ResourceNotFoundException;
import com.mekong.parts.dto.PartDetailDTO;
import com.mekong.parts.dto.PartSummaryDTO;
import com.mekong.parts.dto.StockStatus;
import com.mekong.parts.entity.Part;
import com.mekong.parts.entity.PartInventory;
import com.mekong.parts.repository.PartInventoryRepository;
import com.mekong.parts.repository.PartRepository;
import com.mekong.parts.service.impl.PartCatalogServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

import java.math.BigDecimal;
import java.util.Collections;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PartCatalogServiceUnitTest {

    @Mock
    private PartRepository partRepository;

    @Mock
    private PartInventoryRepository partInventoryRepository;

    private PartCatalogService partCatalogService;

    @BeforeEach
    void setUp() {
        partCatalogService = new PartCatalogServiceImpl(partRepository, partInventoryRepository);
    }

    private Part createSamplePart(UUID id, String partNumber, String name, Integer minSafetyStock) {
        return Part.builder()
                .partId(id)
                .partNumber(partNumber)
                .partName(name)
                .unit("Cái")
                .unitCost(new BigDecimal("100000.00"))
                .retailPrice(new BigDecimal("150000.00"))
                .warrantyMonths((short) 12)
                .minSafetyStock(minSafetyStock)
                .build();
    }

    private PartInventory createSampleInventory(UUID partId, int onHand, int reserved) {
        return PartInventory.builder()
                .inventoryId(1)
                .partId(partId)
                .warehouseLocation("KHO-A-01")
                .quantityOnHand(onHand)
                .quantityReserved(reserved)
                .quantityAvailable(onHand - reserved)
                .build();
    }

    @Test
    @DisplayName("Lấy danh mục khi database trống trả về trang rỗng an toàn")
    void getPartsCatalog_whenEmpty_returnsEmptyPage() {
        when(partRepository.findAll(any(Pageable.class)))
                .thenReturn(new PageImpl<>(Collections.emptyList()));

        Page<PartSummaryDTO> result = partCatalogService.getPartsCatalog(null, PageRequest.of(0, 20));

        assertNotNull(result);
        assertTrue(result.isEmpty());
        assertEquals(0, result.getTotalElements());
        verify(partInventoryRepository, never()).findByPartIdIn(any());
    }

    @Test
    @DisplayName("Tìm kiếm có từ khóa gọi hàm searchByKeyword và batch query tồn kho tránh N+1")
    void getPartsCatalog_withKeyword_performsSearchAndBatchInventory() {
        UUID id1 = UUID.randomUUID();
        UUID id2 = UUID.randomUUID();
        Part p1 = createSamplePart(id1, "PT-001", "Brake Pad", 10);
        Part p2 = createSamplePart(id2, "PT-002", "Oil Filter", 10);

        when(partRepository.searchByKeyword(eq("Brake"), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(p1, p2)));

        PartInventory inv1 = createSampleInventory(id1, 20, 2); // available = 18 > 10 (IN_STOCK)
        // inv2 thiếu -> NO_INVENTORY_RECORD
        when(partInventoryRepository.findByPartIdIn(List.of(id1, id2)))
                .thenReturn(List.of(inv1));

        Page<PartSummaryDTO> result = partCatalogService.getPartsCatalog("Brake", PageRequest.of(0, 10));

        assertEquals(2, result.getContent().size());
        PartSummaryDTO dto1 = result.getContent().get(0);
        assertEquals("PT-001", dto1.getPartNumber());
        assertEquals(18, dto1.getQuantityAvailable());
        assertEquals(StockStatus.IN_STOCK, dto1.getStockStatus());

        PartSummaryDTO dto2 = result.getContent().get(1);
        assertEquals("PT-002", dto2.getPartNumber());
        assertNull(dto2.getQuantityAvailable());
        assertEquals(StockStatus.NO_INVENTORY_RECORD, dto2.getStockStatus());

        // Xác nhận chỉ gọi đúng 1 lần batch query tồn kho
        verify(partInventoryRepository, times(1)).findByPartIdIn(any());
    }

    @Test
    @DisplayName("Tìm kiếm với keyword khoảng trắng coi như rỗng và gọi findAll")
    void getPartsCatalog_withBlankKeyword_callsFindAll() {
        when(partRepository.findAll(any(Pageable.class)))
                .thenReturn(new PageImpl<>(Collections.emptyList()));

        partCatalogService.getPartsCatalog("   ", PageRequest.of(0, 10));

        verify(partRepository, times(1)).findAll(any(Pageable.class));
        verify(partRepository, never()).searchByKeyword(anyString(), any(Pageable.class));
    }

    @Test
    @DisplayName("Phân trang không có sort được tự động bổ sung sort theo partNumber ASC để đảm bảo thứ tự ổn định")
    void getPartsCatalog_ensuresDeterministicSort() {
        when(partRepository.findAll(any(Pageable.class)))
                .thenReturn(new PageImpl<>(Collections.emptyList()));

        Pageable unsorted = PageRequest.of(0, 20);
        partCatalogService.getPartsCatalog(null, unsorted);

        ArgumentCaptor<Pageable> captor = ArgumentCaptor.forClass(Pageable.class);
        verify(partRepository).findAll(captor.capture());

        Sort sort = captor.getValue().getSort();
        assertTrue(sort.isSorted());
        assertNotNull(sort.getOrderFor("partNumber"));
    }

    @Test
    @DisplayName("Validation chặn size quá lớn (> 100) hoặc size <= 0 hoặc page < 0")
    void getPartsCatalog_validationErrors() {
        assertThrows(IllegalArgumentException.class, () ->
                partCatalogService.getPartsCatalog(null, PageRequest.of(0, 101)));

        assertThrows(IllegalArgumentException.class, () ->
                partCatalogService.getPartsCatalog(null, PageRequest.of(0, 0)));

        assertThrows(IllegalArgumentException.class, () ->
                partCatalogService.getPartsCatalog(null, PageRequest.of(-1, 20)));
    }

    @Test
    @DisplayName("Lấy chi tiết phụ tùng theo ID thành công")
    void getPartDetailById_success() {
        UUID partId = UUID.randomUUID();
        Part part = createSamplePart(partId, "PT-100", "Spark Plug", 5);
        PartInventory inv = createSampleInventory(partId, 5, 0); // available = 5 <= 5 (LOW_STOCK)

        when(partRepository.findById(partId)).thenReturn(Optional.of(part));
        when(partInventoryRepository.findByPartId(partId)).thenReturn(Optional.of(inv));

        PartDetailDTO detail = partCatalogService.getPartDetailById(partId);

        assertNotNull(detail);
        assertEquals("PT-100", detail.getPartNumber());
        assertEquals("KHO-A-01", detail.getWarehouseLocation());
        assertEquals(5, detail.getQuantityAvailable());
        assertEquals(StockStatus.LOW_STOCK, detail.getStockStatus());
    }

    @Test
    @DisplayName("Lấy chi tiết phụ tùng theo ID ném ResourceNotFoundException nếu không tồn tại")
    void getPartDetailById_notFound() {
        UUID randomId = UUID.randomUUID();
        when(partRepository.findById(randomId)).thenReturn(Optional.empty());

        assertThrows(ResourceNotFoundException.class, () ->
                partCatalogService.getPartDetailById(randomId));
    }

    @Test
    @DisplayName("Lấy chi tiết phụ tùng theo mã partNumber thành công")
    void getPartDetailByPartNumber_success() {
        UUID partId = UUID.randomUUID();
        Part part = createSamplePart(partId, "PT-200", "Air Filter", 10);
        PartInventory inv = createSampleInventory(partId, 0, 0); // available = 0 (OUT_OF_STOCK)

        when(partRepository.findByPartNumber("PT-200")).thenReturn(Optional.of(part));
        when(partInventoryRepository.findByPartId(partId)).thenReturn(Optional.of(inv));

        PartDetailDTO detail = partCatalogService.getPartDetailByPartNumber("PT-200");

        assertNotNull(detail);
        assertEquals("PT-200", detail.getPartNumber());
        assertEquals(0, detail.getQuantityAvailable());
        assertEquals(StockStatus.OUT_OF_STOCK, detail.getStockStatus());
    }

    @Test
    @DisplayName("Lấy chi tiết phụ tùng theo mã partNumber ném ResourceNotFoundException nếu không tìm thấy")
    void getPartDetailByPartNumber_notFound() {
        when(partRepository.findByPartNumber("PT-999")).thenReturn(Optional.empty());

        assertThrows(ResourceNotFoundException.class, () ->
                partCatalogService.getPartDetailByPartNumber("PT-999"));
    }

    @Test
    @DisplayName("Tham số mã phụ tùng hoặc ID rỗng ném IllegalArgumentException")
    void getPartDetail_invalidParameters() {
        assertThrows(IllegalArgumentException.class, () ->
                partCatalogService.getPartDetailById(null));

        assertThrows(IllegalArgumentException.class, () ->
                partCatalogService.getPartDetailByPartNumber("   "));
    }
}
