package com.mekong.parts.service;

import com.mekong.parts.dto.PartCommercialStatus;
import com.mekong.parts.dto.PartReorderSuggestionDTO;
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

import java.util.Collections;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@DisplayName("Unit Test: Nghiệp vụ Đề xuất đặt hàng PartReorderSuggestion (15 Kịch bản chuẩn)")
class PartReorderSuggestionUnitTest {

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

    private Object[] createRow(UUID partId, String partNumber, String partName, String unit,
                               String status, int onHand, int reserved, int available,
                               int minSafetyStock, int incomingQty, String location,
                               int suggestedQty, int hasInventory) {
        return new Object[]{
                partId,
                partNumber,
                partName,
                unit,
                status,
                onHand,
                reserved,
                available,
                minSafetyStock,
                incomingQty,
                location,
                suggestedQty,
                hasInventory
        };
    }

    @Test
    @DisplayName("Kịch bản 1: Tồn khả dụng thấp hơn minSafetyStock (Không có hàng OEM đang về -> suggested = deficit)")
    void testScenario1_AvailableLessThanMinSafetyStock() {
        UUID partId = UUID.randomUUID();
        // onHand=10, reserved=5 -> available=5, minSafetyStock=20, incoming=0 -> deficit=15, suggested=15
        Object[] row = createRow(partId, "PT-001", "Má phanh trước", "Bộ", "ACTIVE", 10, 5, 5, 20, 0, "KHO-A", 15, 1);

        when(entityManager.createNativeQuery(anyString()))
                .thenReturn(countQuery)
                .thenReturn(dataQuery);
        when(countQuery.getSingleResult()).thenReturn(1L);
        when(dataQuery.getResultList()).thenReturn(List.<Object[]>of(row));

        Page<PartReorderSuggestionDTO> page = inventoryService.getReorderSuggestions(null, null, false, PageRequest.of(0, 20));

        assertNotNull(page);
        assertEquals(1, page.getTotalElements());
        PartReorderSuggestionDTO item = page.getContent().get(0);
        assertEquals(15, item.getSuggestedOrderQuantity());
        assertEquals(5, item.getQuantityAvailable());
        assertEquals(20, item.getMinSafetyStock());
        assertEquals(0, item.getIncomingQuantity());
        assertTrue(item.getReason().contains("chưa có đơn hàng OEM đang về"));
    }

    @Test
    @DisplayName("Kịch bản 2: Tồn khả dụng bằng minSafetyStock (suggested = 0, vừa chạm ngưỡng)")
    void testScenario2_AvailableEqualsMinSafetyStock() {
        UUID partId = UUID.randomUUID();
        // onHand=20, reserved=0 -> available=20, minSafetyStock=20, incoming=0 -> suggested=0
        Object[] row = createRow(partId, "PT-002", "Lọc nhớt động cơ", "Cái", "ACTIVE", 20, 0, 20, 20, 0, "KHO-A", 0, 1);

        when(entityManager.createNativeQuery(anyString()))
                .thenReturn(countQuery)
                .thenReturn(dataQuery);
        when(countQuery.getSingleResult()).thenReturn(1L);
        when(dataQuery.getResultList()).thenReturn(List.<Object[]>of(row));

        Page<PartReorderSuggestionDTO> page = inventoryService.getReorderSuggestions(null, null, false, PageRequest.of(0, 20));

        PartReorderSuggestionDTO item = page.getContent().get(0);
        assertEquals(0, item.getSuggestedOrderQuantity());
        assertTrue(item.getReason().contains("vừa chạm ngưỡng an toàn"));
    }

    @Test
    @DisplayName("Kịch bản 3: Tồn khả dụng cao hơn minSafetyStock (suggested = 0, kho đủ hàng)")
    void testScenario3_AvailableGreaterThanMinSafetyStock() {
        UUID partId = UUID.randomUUID();
        // onHand=50, reserved=10 -> available=40, minSafetyStock=20 -> suggested=0
        Object[] row = createRow(partId, "PT-003", "Bugi Denso Iridium", "Cái", "ACTIVE", 50, 10, 40, 20, 0, "KHO-B", 0, 1);

        when(entityManager.createNativeQuery(anyString()))
                .thenReturn(countQuery)
                .thenReturn(dataQuery);
        when(countQuery.getSingleResult()).thenReturn(1L);
        when(dataQuery.getResultList()).thenReturn(List.<Object[]>of(row));

        Page<PartReorderSuggestionDTO> page = inventoryService.getReorderSuggestions(null, null, false, PageRequest.of(0, 20));

        PartReorderSuggestionDTO item = page.getContent().get(0);
        assertEquals(0, item.getSuggestedOrderQuantity());
        assertTrue(item.getReason().contains("kho đủ hàng"));
    }

    @Test
    @DisplayName("Kịch bản 4: Tồn thực tế cao nhưng phần lớn đã được giữ (Reserved cao -> Available thấp -> suggested > 0)")
    void testScenario4_OnHandHighReservedHigh_AvailableLow() {
        UUID partId = UUID.randomUUID();
        // onHand=100, reserved=95 -> available=5, minSafetyStock=30, incoming=0 -> deficit=25, suggested=25
        Object[] row = createRow(partId, "PT-004", "Dầu phanh DOT 4", "Chai", "ACTIVE", 100, 95, 5, 30, 0, "KHO-A", 25, 1);

        when(entityManager.createNativeQuery(anyString()))
                .thenReturn(countQuery)
                .thenReturn(dataQuery);
        when(countQuery.getSingleResult()).thenReturn(1L);
        when(dataQuery.getResultList()).thenReturn(List.<Object[]>of(row));

        Page<PartReorderSuggestionDTO> page = inventoryService.getReorderSuggestions(null, null, false, PageRequest.of(0, 20));

        PartReorderSuggestionDTO item = page.getContent().get(0);
        assertEquals(25, item.getSuggestedOrderQuantity());
        assertEquals(100, item.getQuantityOnHand());
        assertEquals(95, item.getQuantityReserved());
        assertEquals(5, item.getQuantityAvailable());
    }

    @Test
    @DisplayName("Kịch bản 5: Tồn khả dụng bằng 0 (suggested = minSafetyStock)")
    void testScenario5_AvailableZero() {
        UUID partId = UUID.randomUUID();
        // onHand=10, reserved=10 -> available=0, minSafetyStock=15, incoming=0 -> suggested=15
        Object[] row = createRow(partId, "PT-005", "Dây curoa tổng", "Sợi", "ACTIVE", 10, 10, 0, 15, 0, "KHO-C", 15, 1);

        when(entityManager.createNativeQuery(anyString()))
                .thenReturn(countQuery)
                .thenReturn(dataQuery);
        when(countQuery.getSingleResult()).thenReturn(1L);
        when(dataQuery.getResultList()).thenReturn(List.<Object[]>of(row));

        Page<PartReorderSuggestionDTO> page = inventoryService.getReorderSuggestions(null, null, false, PageRequest.of(0, 20));

        PartReorderSuggestionDTO item = page.getContent().get(0);
        assertEquals(15, item.getSuggestedOrderQuantity());
        assertEquals(0, item.getQuantityAvailable());
    }

    @Test
    @DisplayName("Kịch bản 6: Phụ tùng DISCONTINUED (suggested = 0 dù tồn khả dụng < minSafetyStock)")
    void testScenario6_DiscontinuedPart() {
        UUID partId = UUID.randomUUID();
        // status=DISCONTINUED, available=0, minSafetyStock=10 -> suggested=0
        Object[] row = createRow(partId, "PT-006", "Cản trước mẫu cũ 2015", "Cái", "DISCONTINUED", 0, 0, 0, 10, 0, "KHO-C", 0, 1);

        when(entityManager.createNativeQuery(anyString()))
                .thenReturn(countQuery)
                .thenReturn(dataQuery);
        when(countQuery.getSingleResult()).thenReturn(1L);
        when(dataQuery.getResultList()).thenReturn(List.<Object[]>of(row));

        Page<PartReorderSuggestionDTO> page = inventoryService.getReorderSuggestions(null, null, false, PageRequest.of(0, 20));

        PartReorderSuggestionDTO item = page.getContent().get(0);
        assertEquals(0, item.getSuggestedOrderQuantity());
        assertEquals(PartCommercialStatus.DISCONTINUED, item.getCommercialStatus());
        assertTrue(item.getReason().contains("ngừng kinh doanh (DISCONTINUED)"));
    }

    @Test
    @DisplayName("Kịch bản 7: Phụ tùng không có bản ghi inventory (hasInventory=0 -> OnHand=0, Available=0, suggested=minSafetyStock)")
    void testScenario7_MissingInventoryRecord() {
        UUID partId = UUID.randomUUID();
        // hasInventory=0, minSafetyStock=25, incoming=0 -> suggested=25
        Object[] row = createRow(partId, "PT-007", "Gạt mưa silicon mới", "Cặp", "ACTIVE", 0, 0, 0, 25, 0, null, 25, 0);

        when(entityManager.createNativeQuery(anyString()))
                .thenReturn(countQuery)
                .thenReturn(dataQuery);
        when(countQuery.getSingleResult()).thenReturn(1L);
        when(dataQuery.getResultList()).thenReturn(List.<Object[]>of(row));

        Page<PartReorderSuggestionDTO> page = inventoryService.getReorderSuggestions(null, null, false, PageRequest.of(0, 20));

        PartReorderSuggestionDTO item = page.getContent().get(0);
        assertEquals(25, item.getSuggestedOrderQuantity());
        assertEquals(0, item.getQuantityOnHand());
        assertEquals(0, item.getQuantityAvailable());
        assertNull(item.getWarehouseLocation());
        assertTrue(item.getReason().contains("Chưa có bản ghi tồn kho"));
    }

    @Test
    @DisplayName("Kịch bản 8: OEM đang về đủ bù tồn thiếu (incoming >= deficit -> suggested = 0)")
    void testScenario8_OemIncomingCoversDeficit() {
        UUID partId = UUID.randomUUID();
        // available=5, minSafetyStock=20 -> deficit=15; incoming=20 -> suggested=0
        Object[] row = createRow(partId, "PT-008", "Đèn pha LED Fortuner", "Cái", "ACTIVE", 5, 0, 5, 20, 20, "KHO-A", 0, 1);

        when(entityManager.createNativeQuery(anyString()))
                .thenReturn(countQuery)
                .thenReturn(dataQuery);
        when(countQuery.getSingleResult()).thenReturn(1L);
        when(dataQuery.getResultList()).thenReturn(List.<Object[]>of(row));

        Page<PartReorderSuggestionDTO> page = inventoryService.getReorderSuggestions(null, null, false, PageRequest.of(0, 20));

        PartReorderSuggestionDTO item = page.getContent().get(0);
        assertEquals(0, item.getSuggestedOrderQuantity());
        assertEquals(20, item.getIncomingQuantity());
        assertTrue(item.getReason().contains("đã có đơn hàng OEM đang về đủ bù đắp"));
    }

    @Test
    @DisplayName("Kịch bản 9: OEM đang về nhưng chỉ bù được một phần (0 < incoming < deficit -> suggested = deficit - incoming)")
    void testScenario9_OemIncomingCoversPartialDeficit() {
        UUID partId = UUID.randomUUID();
        // available=2, minSafetyStock=20 -> deficit=18; incoming=10 -> suggested=8
        Object[] row = createRow(partId, "PT-009", "Cao su chân máy", "Cái", "ACTIVE", 2, 0, 2, 20, 10, "KHO-B", 8, 1);

        when(entityManager.createNativeQuery(anyString()))
                .thenReturn(countQuery)
                .thenReturn(dataQuery);
        when(countQuery.getSingleResult()).thenReturn(1L);
        when(dataQuery.getResultList()).thenReturn(List.<Object[]>of(row));

        Page<PartReorderSuggestionDTO> page = inventoryService.getReorderSuggestions(null, null, false, PageRequest.of(0, 20));

        PartReorderSuggestionDTO item = page.getContent().get(0);
        assertEquals(8, item.getSuggestedOrderQuantity());
        assertEquals(10, item.getIncomingQuantity());
        assertTrue(item.getReason().contains("hàng OEM đang về chỉ bù được một phần"));
    }

    @Test
    @DisplayName("Kịch bản 10: OEM đã nhận một phần (chỉ tính phần chưa nhận quantityOrdered - quantityReceived)")
    void testScenario10_OemPartiallyReceived() {
        UUID partId = UUID.randomUUID();
        // PO ordered 50, received 30 -> remaining incoming = 20
        // minSafetyStock=30, available=0 -> deficit=30; remaining incoming=20 -> suggested = 10
        Object[] row = createRow(partId, "PT-010", "Giảm xóc sau Corolla Cross", "Cây", "ACTIVE", 0, 0, 0, 30, 20, "KHO-A", 10, 1);

        when(entityManager.createNativeQuery(anyString()))
                .thenReturn(countQuery)
                .thenReturn(dataQuery);
        when(countQuery.getSingleResult()).thenReturn(1L);
        when(dataQuery.getResultList()).thenReturn(List.<Object[]>of(row));

        Page<PartReorderSuggestionDTO> page = inventoryService.getReorderSuggestions(null, null, false, PageRequest.of(0, 20));

        PartReorderSuggestionDTO item = page.getContent().get(0);
        assertEquals(10, item.getSuggestedOrderQuantity());
        assertEquals(20, item.getIncomingQuantity());
    }

    @Test
    @DisplayName("Kịch bản 11 & 12: Đảm bảo SQL loại trừ PO DRAFT và Backorder có target_job_card_id")
    void testScenario11And12_SqlFiltersDraftAndJobCardBackorder() {
        ArgumentCaptor<String> sqlCaptor = ArgumentCaptor.forClass(String.class);

        when(entityManager.createNativeQuery(sqlCaptor.capture()))
                .thenReturn(countQuery)
                .thenReturn(dataQuery);
        when(countQuery.getSingleResult()).thenReturn(0L);

        inventoryService.getReorderSuggestions(null, null, false, PageRequest.of(0, 20));

        List<String> executedSqls = sqlCaptor.getAllValues();
        assertFalse(executedSqls.isEmpty());

        String sql = executedSqls.get(0);
        // Kiểm tra điều kiện loại trừ Backorder riêng cho Job Card
        assertTrue(sql.contains("poi.target_job_card_id IS NULL"),
                "SQL bắt buộc phải loại trừ đơn PO Backorder gắn Job Card riêng");
        // Kiểm tra điều kiện chỉ lấy đơn đã xác nhận / đang về, loại bỏ DRAFT
        assertTrue(sql.contains("po.order_status IN ('ORDERED_FACTORY', 'IN_TRANSIT')"),
                "SQL bắt buộc phải chỉ tính PO có trạng thái ORDERED_FACTORY hoặc IN_TRANSIT, loại trừ DRAFT");
    }

    @Test
    @DisplayName("Kịch bản 13: Nhiều dòng PO items được gom nhóm theo part_id không bị đếm trùng")
    void testScenario13_GroupingByPartIdPreventsDoubleCounting() {
        ArgumentCaptor<String> sqlCaptor = ArgumentCaptor.forClass(String.class);

        when(entityManager.createNativeQuery(sqlCaptor.capture()))
                .thenReturn(countQuery)
                .thenReturn(dataQuery);
        when(countQuery.getSingleResult()).thenReturn(0L);

        inventoryService.getReorderSuggestions(null, null, false, PageRequest.of(0, 20));

        String sql = sqlCaptor.getAllValues().get(0);
        assertTrue(sql.contains("GROUP BY poi.part_id"), "Subquery phải GROUP BY poi.part_id để chống đếm trùng");
    }

    @Test
    @DisplayName("Kịch bản 14: Tính toán thuần đọc (Read-only), không gọi flush, persist, merge hay mutate database")
    void testScenario14_ReadOnlyNoMutation() {
        when(entityManager.createNativeQuery(anyString())).thenReturn(countQuery);
        when(countQuery.getSingleResult()).thenReturn(0L);

        inventoryService.getReorderSuggestions(null, null, false, PageRequest.of(0, 20));

        // Khẳng định không có bất kỳ lệnh sửa đổi dữ liệu nào
        verify(entityManager, never()).persist(any());
        verify(entityManager, never()).merge(any());
        verify(entityManager, never()).remove(any());
        verify(entityManager, never()).flush();
    }

    @Test
    @DisplayName("Kịch bản 15: Phân trang, lọc keyword, lọc location, lọc onlySuggested và sắp xếp")
    void testScenario15_PaginationFilteringAndSorting() {
        ArgumentCaptor<String> sqlCaptor = ArgumentCaptor.forClass(String.class);

        when(entityManager.createNativeQuery(sqlCaptor.capture()))
                .thenReturn(countQuery)
                .thenReturn(dataQuery);
        when(countQuery.getSingleResult()).thenReturn(5L);
        when(dataQuery.getResultList()).thenReturn(Collections.emptyList());

        Pageable pageable = PageRequest.of(1, 10, Sort.by(Sort.Direction.DESC, "suggestedOrderQuantity"));
        inventoryService.getReorderSuggestions("KHO-A", "Lọc gió", true, pageable);

        List<String> sqls = sqlCaptor.getAllValues();
        assertTrue(sqls.size() >= 2);

        String countSql = sqls.get(0);
        String dataSql = sqls.get(1);

        // Kiểm tra lọc keyword
        assertTrue(dataSql.contains("LOWER(p.part_number) LIKE LOWER(:keyword)"));
        // Kiểm tra lọc location
        assertTrue(dataSql.contains("LOWER(pi.warehouse_location) LIKE LOWER(:location)"));
        // Kiểm tra lọc onlySuggested
        assertTrue(dataSql.contains("p.status <> 'DISCONTINUED'"));
        // Kiểm tra câu ORDER BY
        assertTrue(dataSql.contains("ORDER BY suggested_order_quantity DESC, p.part_number ASC"));

        // Kiểm tra pagination offset và maxResults
        verify(dataQuery).setFirstResult(10);
        verify(dataQuery).setMaxResults(10);
    }
}
