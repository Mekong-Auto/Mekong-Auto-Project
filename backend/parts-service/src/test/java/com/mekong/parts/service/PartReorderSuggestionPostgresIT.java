package com.mekong.parts.service;

import com.mekong.parts.PartsServiceApplication;
import com.mekong.parts.dto.PartCommercialStatus;
import com.mekong.parts.dto.PartPurchaseOrderStatus;
import com.mekong.parts.dto.PartReorderSuggestionDTO;
import com.mekong.parts.entity.Part;
import com.mekong.parts.entity.PartInventory;
import com.mekong.parts.entity.PartPOItem;
import com.mekong.parts.entity.PartPurchaseOrder;
import com.mekong.parts.repository.PartInventoryRepository;
import com.mekong.parts.repository.PartPOItemRepository;
import com.mekong.parts.repository.PartPurchaseOrderRepository;
import com.mekong.parts.repository.PartRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(classes = PartsServiceApplication.class)
@DisplayName("Integration Test: Đề xuất đặt hàng PartReorderSuggestion trên PostgreSQL 17 Thật")
public class PartReorderSuggestionPostgresIT {

    @Autowired
    private PartInventoryService partInventoryService;

    @Autowired
    private PartRepository partRepository;

    @Autowired
    private PartInventoryRepository partInventoryRepository;

    @Autowired
    private PartPurchaseOrderRepository poRepository;

    @Autowired
    private PartPOItemRepository poItemRepository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private String testPrefix;

    @BeforeEach
    void setUp() {
        testPrefix = "REORDER-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
    }

    private Part createPart(String partNumber, String partName, PartCommercialStatus status, int minSafetyStock) {
        Part part = new Part();
        part.setPartNumber(partNumber);
        part.setPartName(partName);
        part.setUnit("Cái");
        part.setRetailPrice(new BigDecimal("250000.00"));
        part.setUnitCost(new BigDecimal("180000.00"));
        part.setMinSafetyStock(minSafetyStock);
        part.setStatus(status);
        return partRepository.save(part);
    }

    private PartInventory createInventory(UUID partId, String location, int onHand, int reserved) {
        PartInventory inventory = new PartInventory();
        inventory.setPartId(partId);
        inventory.setWarehouseLocation(location);
        inventory.setQuantityOnHand(onHand);
        inventory.setQuantityReserved(reserved);
        return partInventoryRepository.save(inventory);
    }

    private PartPurchaseOrder createPO(String poNumber, PartPurchaseOrderStatus status) {
        PartPurchaseOrder po = new PartPurchaseOrder();
        po.setPoNumber(poNumber);
        po.setCreatedBy(UUID.randomUUID());
        po.setOrderStatus(status);
        po.setExpectedDeliveryDate(LocalDate.now().plusDays(7));
        po.setCreatedAt(LocalDateTime.now());
        return poRepository.save(po);
    }

    private PartPOItem createPOItem(PartPurchaseOrder po, UUID partId, int ordered, int received, UUID targetJobCardId) {
        PartPOItem item = new PartPOItem();
        item.setPurchaseOrder(po);
        item.setPartId(partId);
        item.setQuantityOrdered(ordered);
        item.setQuantityReceived(received);
        item.setTargetJobCardId(targetJobCardId);
        return poItemRepository.save(item);
    }

    @Test
    @DisplayName("IT-01: Tính toán đề xuất đặt hàng chuẩn khi tồn khả dụng < minSafetyStock và không có hàng OEM về")
    void testReorderDeficitWithoutIncoming() {
        Part p = createPart(testPrefix + "-01", "Lọc nhớt IT", PartCommercialStatus.ACTIVE, 30);
        createInventory(p.getPartId(), "KHO-IT-01", 10, 2); // available = 8, deficit = 22

        Page<PartReorderSuggestionDTO> page = partInventoryService.getReorderSuggestions(
                "KHO-IT-01", testPrefix + "-01", false, PageRequest.of(0, 10));

        assertEquals(1, page.getTotalElements());
        PartReorderSuggestionDTO dto = page.getContent().get(0);
        assertEquals(p.getPartId(), dto.getPartId());
        assertEquals(8, dto.getQuantityAvailable());
        assertEquals(30, dto.getMinSafetyStock());
        assertEquals(0, dto.getIncomingQuantity());
        assertEquals(22, dto.getSuggestedOrderQuantity());
        assertTrue(dto.getReason().contains("chưa có đơn hàng OEM đang về"));
    }

    @Test
    @DisplayName("IT-02: Đơn OEM trạng thái ORDERED_FACTORY hoặc IN_TRANSIT được cộng vào incomingQuantity và giảm đề xuất")
    void testReorderWithEligibleIncomingPO() {
        Part p = createPart(testPrefix + "-02", "Bugi Denso IT", PartCommercialStatus.ACTIVE, 50);
        createInventory(p.getPartId(), "KHO-IT-02", 15, 5); // available = 10, deficit = 40

        PartPurchaseOrder po1 = createPO(testPrefix + "-PO-01", PartPurchaseOrderStatus.ORDERED_FACTORY);
        createPOItem(po1, p.getPartId(), 25, 0, null); // 25 incoming

        PartPurchaseOrder po2 = createPO(testPrefix + "-PO-02", PartPurchaseOrderStatus.IN_TRANSIT);
        createPOItem(po2, p.getPartId(), 10, 0, null); // 10 incoming

        Page<PartReorderSuggestionDTO> page = partInventoryService.getReorderSuggestions(
                "KHO-IT-02", testPrefix + "-02", false, PageRequest.of(0, 10));

        assertEquals(1, page.getTotalElements());
        PartReorderSuggestionDTO dto = page.getContent().get(0);
        assertEquals(35, dto.getIncomingQuantity(), "Tổng hàng OEM đang về phải là 25 + 10 = 35");
        assertEquals(5, dto.getSuggestedOrderQuantity(), "Số lượng đề xuất phải là 40 - 35 = 5");
        assertTrue(dto.getReason().contains("hàng OEM đang về chỉ bù được một phần"));
    }

    @Test
    @DisplayName("IT-03: Loại trừ đơn PO DRAFT và PO đã RECEIVED khỏi incomingQuantity")
    void testReorderExcludesDraftAndReceivedPO() {
        Part p = createPart(testPrefix + "-03", "Càng chữ A IT", PartCommercialStatus.ACTIVE, 20);
        createInventory(p.getPartId(), "KHO-IT-03", 5, 0); // available = 5, deficit = 15

        // Đơn DRAFT: chưa gửi OEM, không tính
        PartPurchaseOrder poDraft = createPO(testPrefix + "-PO-DRAFT", PartPurchaseOrderStatus.DRAFT);
        createPOItem(poDraft, p.getPartId(), 10, 0, null);

        // Đơn RECEIVED: đã nhập kho xong, không tính
        PartPurchaseOrder poReceived = createPO(testPrefix + "-PO-REC", PartPurchaseOrderStatus.RECEIVED);
        createPOItem(poReceived, p.getPartId(), 10, 10, null);

        Page<PartReorderSuggestionDTO> page = partInventoryService.getReorderSuggestions(
                "KHO-IT-03", testPrefix + "-03", false, PageRequest.of(0, 10));

        assertEquals(1, page.getTotalElements());
        PartReorderSuggestionDTO dto = page.getContent().get(0);
        assertEquals(0, dto.getIncomingQuantity(), "Hàng DRAFT và RECEIVED không được tính vào incoming");
        assertEquals(15, dto.getSuggestedOrderQuantity());
    }

    @Test
    @DisplayName("IT-04: Loại trừ PO Backorder gắn Job Card riêng khỏi incomingQuantity")
    void testReorderExcludesJobCardDedicatedBackorder() {
        Part p = createPart(testPrefix + "-04", "Thước lái trợ lực IT", PartCommercialStatus.ACTIVE, 10);
        createInventory(p.getPartId(), "KHO-IT-04", 2, 0); // available = 2, deficit = 8

        // PO Backorder gắn Job Card riêng: không tính bù cho tồn an toàn chung
        UUID targetJobCardId = UUID.randomUUID();
        PartPurchaseOrder poJobCard = createPO(testPrefix + "-PO-JC", PartPurchaseOrderStatus.IN_TRANSIT);
        createPOItem(poJobCard, p.getPartId(), 5, 0, targetJobCardId);

        Page<PartReorderSuggestionDTO> page = partInventoryService.getReorderSuggestions(
                "KHO-IT-04", testPrefix + "-04", false, PageRequest.of(0, 10));

        assertEquals(1, page.getTotalElements());
        PartReorderSuggestionDTO dto = page.getContent().get(0);
        assertEquals(0, dto.getIncomingQuantity(), "PO Backorder gắn Job Card không được tính vào tồn an toàn");
        assertEquals(8, dto.getSuggestedOrderQuantity());
    }

    @Test
    @DisplayName("IT-05: Phụ tùng DISCONTINUED luôn có suggestedOrderQuantity = 0")
    void testReorderDiscontinuedPart() {
        Part p = createPart(testPrefix + "-05", "Đèn hậu cũ IT", PartCommercialStatus.DISCONTINUED, 20);
        createInventory(p.getPartId(), "KHO-IT-05", 0, 0); // available = 0

        Page<PartReorderSuggestionDTO> page = partInventoryService.getReorderSuggestions(
                "KHO-IT-05", testPrefix + "-05", false, PageRequest.of(0, 10));

        assertEquals(1, page.getTotalElements());
        PartReorderSuggestionDTO dto = page.getContent().get(0);
        assertEquals(0, dto.getSuggestedOrderQuantity());
        assertEquals(PartCommercialStatus.DISCONTINUED, dto.getCommercialStatus());
        assertTrue(dto.getReason().contains("DISCONTINUED"));
    }

    @Test
    @DisplayName("IT-06: Phụ tùng chưa có bản ghi tồn kho vẫn hiển thị đề xuất theo minSafetyStock")
    void testReorderMissingInventoryRecord() {
        Part p = createPart(testPrefix + "-06", "Linh kiện mới chưa nhập kho IT", PartCommercialStatus.ACTIVE, 15);
        // Không tạo bản ghi part_inventory

        Page<PartReorderSuggestionDTO> page = partInventoryService.getReorderSuggestions(
                null, testPrefix + "-06", false, PageRequest.of(0, 10));

        assertEquals(1, page.getTotalElements());
        PartReorderSuggestionDTO dto = page.getContent().get(0);
        assertEquals(0, dto.getQuantityOnHand());
        assertEquals(0, dto.getQuantityAvailable());
        assertNull(dto.getWarehouseLocation());
        assertEquals(15, dto.getSuggestedOrderQuantity());
        assertTrue(dto.getReason().contains("Chưa có bản ghi tồn kho"));
    }

    @Test
    @DisplayName("IT-07: Bộ lọc onlySuggested=true chỉ trả về các mặt hàng có suggestedOrderQuantity > 0")
    void testReorderFilterOnlySuggested() {
        // Tạo 1 mặt hàng đủ hàng (suggested = 0)
        Part p1 = createPart(testPrefix + "-07A", "Mặt hàng đủ kho IT", PartCommercialStatus.ACTIVE, 10);
        createInventory(p1.getPartId(), "KHO-IT-07", 20, 0); // available = 20 > 10

        // Tạo 1 mặt hàng thiếu hàng (suggested = 15)
        Part p2 = createPart(testPrefix + "-07B", "Mặt hàng thiếu kho IT", PartCommercialStatus.ACTIVE, 20);
        createInventory(p2.getPartId(), "KHO-IT-07", 5, 0); // available = 5 < 20

        Page<PartReorderSuggestionDTO> page = partInventoryService.getReorderSuggestions(
                "KHO-IT-07", testPrefix + "-07", true, PageRequest.of(0, 10));

        assertEquals(1, page.getTotalElements(), "onlySuggested=true chỉ được trả về 1 mặt hàng thiếu");
        assertEquals(p2.getPartId(), page.getContent().get(0).getPartId());
        assertEquals(15, page.getContent().get(0).getSuggestedOrderQuantity());
    }

    @Test
    @DisplayName("IT-08: Đảm bảo tính toán thuần đọc (Read-only), không làm thay đổi bảng tồn kho hay giao dịch kho")
    void testReorderReadOnlyVerification() {
        Part p = createPart(testPrefix + "-08", "Cảm biến oxy IT", PartCommercialStatus.ACTIVE, 25);
        createInventory(p.getPartId(), "KHO-IT-08", 5, 2);

        int initialTransactions = jdbcTemplate.queryForObject(
                "SELECT count(*) FROM part_stock_transactions", Integer.class);
        int initialPOs = jdbcTemplate.queryForObject(
                "SELECT count(*) FROM parts_purchase_orders", Integer.class);

        // Gọi API đề xuất
        Page<PartReorderSuggestionDTO> page = partInventoryService.getReorderSuggestions(
                "KHO-IT-08", testPrefix + "-08", false, PageRequest.of(0, 10));
        assertNotNull(page);

        // Xác nhận số lượng bản ghi hoàn toàn không thay đổi
        int afterTransactions = jdbcTemplate.queryForObject(
                "SELECT count(*) FROM part_stock_transactions", Integer.class);
        int afterPOs = jdbcTemplate.queryForObject(
                "SELECT count(*) FROM parts_purchase_orders", Integer.class);

        assertEquals(initialTransactions, afterTransactions, "Không được sinh giao dịch kho khi tính toán đề xuất");
        assertEquals(initialPOs, afterPOs, "Không được tự động tạo đơn mua hàng khi tính toán đề xuất");

        // Xác nhận dữ liệu tồn kho không suy chuyển
        PartInventory inv = partInventoryRepository.findByPartId(p.getPartId()).orElseThrow();
        assertEquals(5, inv.getQuantityOnHand());
        assertEquals(2, inv.getQuantityReserved());
    }
}
