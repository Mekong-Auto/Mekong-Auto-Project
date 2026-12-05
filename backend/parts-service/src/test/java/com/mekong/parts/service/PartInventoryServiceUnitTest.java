package com.mekong.parts.service;

import com.mekong.parts.dto.PartInventoryDTO;
import com.mekong.parts.dto.StockStatus;
import com.mekong.parts.service.impl.PartInventoryServiceImpl;
import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

import java.math.BigDecimal;
import java.util.Collections;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@DisplayName("Unit Test: Nghiệp vụ PartInventoryService (Tra cứu & Cảnh báo Tồn kho)")
class PartInventoryServiceUnitTest {

    @Mock
    private EntityManager entityManager;

    @Mock
    private Query countQuery;

    @Mock
    private Query dataQuery;

    private PartInventoryServiceImpl inventoryService;

    @BeforeEach
    void setUp() {
        inventoryService = new PartInventoryServiceImpl(entityManager);
    }

    @Test
    @DisplayName("Ném ngoại lệ IllegalArgumentException khi page âm")
    void testNegativePageThrowsException() {
        Pageable invalidPageable = mock(Pageable.class);
        when(invalidPageable.getPageNumber()).thenReturn(-1);

        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class,
                () -> inventoryService.getInventory(null, null, null, invalidPageable));
        assertTrue(ex.getMessage().contains("page"));
    }

    @Test
    @DisplayName("Ném ngoại lệ IllegalArgumentException khi size <= 0")
    void testZeroPageSizeThrowsException() {
        Pageable pageable = PageRequest.of(0, 1);
        // PageRequest.of requires size > 0, so test via Mock or custom Pageable if needed
        Pageable invalidPageable = mock(Pageable.class);
        when(invalidPageable.getPageNumber()).thenReturn(0);
        when(invalidPageable.getPageSize()).thenReturn(0);

        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class,
                () -> inventoryService.getInventory(null, null, null, invalidPageable));
        assertTrue(ex.getMessage().contains("size"));
    }

    @Test
    @DisplayName("Ném ngoại lệ IllegalArgumentException khi size vượt quá MAX_PAGE_SIZE (100)")
    void testPageSizeExceedsMaxThrowsException() {
        Pageable pageable = PageRequest.of(0, 101);
        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class,
                () -> inventoryService.getInventory(null, null, null, pageable));
        assertTrue(ex.getMessage().contains("100"));
    }

    @Test
    @DisplayName("Ném ngoại lệ IllegalArgumentException khi thuộc tính sort không nằm trong danh sách cho phép")
    void testInvalidSortPropertyThrowsException() {
        Pageable pageable = PageRequest.of(0, 20, Sort.by("hackerField"));
        when(entityManager.createNativeQuery(anyString())).thenReturn(countQuery);
        when(countQuery.getSingleResult()).thenReturn(10L);

        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class,
                () -> inventoryService.getInventory(null, null, null, pageable));
        assertTrue(ex.getMessage().contains("hackerField"));
    }

    @Test
    @DisplayName("Trả về trang rỗng khi count = 0 mà không cần thực thi câu query dữ liệu")
    void testEmptyResultWhenCountIsZero() {
        Pageable pageable = PageRequest.of(0, 20);
        when(entityManager.createNativeQuery(anyString())).thenReturn(countQuery);
        when(countQuery.getSingleResult()).thenReturn(0L);

        Page<PartInventoryDTO> result = inventoryService.getInventory(null, null, null, pageable);

        assertNotNull(result);
        assertEquals(0, result.getTotalElements());
        assertTrue(result.getContent().isEmpty());
        verify(entityManager, times(1)).createNativeQuery(anyString());
    }

    @Test
    @DisplayName("Tra cứu tồn kho thành công và map chính xác các trường DTO kèm stockStatus")
    void testGetInventorySuccessAndMapping() {
        Pageable pageable = PageRequest.of(0, 20);
        UUID partId = UUID.randomUUID();

        Object[] sampleRow = new Object[]{
                partId,
                "PT-000001",
                "Lọc nhớt động cơ Toyota Camry",
                "Cái",
                new BigDecimal("250000.00"),
                10,
                "KHO-A-12-K1",
                50,
                5,
                45
        };

        when(entityManager.createNativeQuery(contains("count(*)"))).thenReturn(countQuery);
        when(countQuery.getSingleResult()).thenReturn(1L);

        when(entityManager.createNativeQuery(contains("SELECT p.part_id"))).thenReturn(dataQuery);
        when(dataQuery.getResultList()).thenReturn(Collections.singletonList(sampleRow));

        Page<PartInventoryDTO> result = inventoryService.getInventory(null, null, null, pageable);

        assertEquals(1, result.getTotalElements());
        assertEquals(1, result.getContent().size());
        PartInventoryDTO dto = result.getContent().get(0);

        assertEquals(partId, dto.getPartId());
        assertEquals("PT-000001", dto.getPartNumber());
        assertEquals("Lọc nhớt động cơ Toyota Camry", dto.getPartName());
        assertEquals("KHO-A-12-K1", dto.getWarehouseLocation());
        assertEquals(50, dto.getQuantityOnHand());
        assertEquals(5, dto.getQuantityReserved());
        assertEquals(45, dto.getQuantityAvailable());
        assertEquals(10, dto.getMinSafetyStock());
        assertEquals(StockStatus.IN_STOCK, dto.getStockStatus());
    }

    @Test
    @DisplayName("Lọc theo trạng thái LOW_STOCK bổ sung điều kiện SQL chính xác")
    void testGetInventoryWithLowStockFilter() {
        Pageable pageable = PageRequest.of(0, 20);
        when(entityManager.createNativeQuery(contains("count(*)"))).thenReturn(countQuery);
        when(countQuery.getSingleResult()).thenReturn(0L);

        inventoryService.getInventory(StockStatus.LOW_STOCK, null, null, pageable);

        ArgumentCaptor<String> captor = ArgumentCaptor.forClass(String.class);
        verify(entityManager).createNativeQuery(captor.capture());
        String countSql = captor.getValue();
        assertTrue(countSql.contains("pi.quantity_available > 0 AND pi.quantity_available <= p.min_safety_stock"));
    }

    @Test
    @DisplayName("Lọc theo trạng thái OUT_OF_STOCK bổ sung điều kiện SQL chính xác")
    void testGetInventoryWithOutOfStockFilter() {
        Pageable pageable = PageRequest.of(0, 20);
        when(entityManager.createNativeQuery(contains("count(*)"))).thenReturn(countQuery);
        when(countQuery.getSingleResult()).thenReturn(0L);

        inventoryService.getInventory(StockStatus.OUT_OF_STOCK, null, null, pageable);

        ArgumentCaptor<String> captor = ArgumentCaptor.forClass(String.class);
        verify(entityManager).createNativeQuery(captor.capture());
        String countSql = captor.getValue();
        assertTrue(countSql.contains("pi.quantity_available <= 0"));
    }

    @Test
    @DisplayName("Lấy danh sách cảnh báo thiếu hụt getLowStockAlerts áp dụng điều kiện <= min_safety_stock")
    void testGetLowStockAlerts() {
        Pageable pageable = PageRequest.of(0, 20);
        when(entityManager.createNativeQuery(contains("count(*)"))).thenReturn(countQuery);
        when(countQuery.getSingleResult()).thenReturn(0L);

        inventoryService.getLowStockAlerts("KHO-A", "Camry", pageable);

        ArgumentCaptor<String> captor = ArgumentCaptor.forClass(String.class);
        verify(entityManager).createNativeQuery(captor.capture());
        String countSql = captor.getValue();
        assertTrue(countSql.contains("pi.quantity_available <= p.min_safety_stock"));
        assertTrue(countSql.contains("LOWER(:keyword)"));
        assertTrue(countSql.contains("LOWER(:location)"));
    }
}
