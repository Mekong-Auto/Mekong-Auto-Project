package com.mekong.parts.service;

import com.mekong.parts.PartsServiceApplication;
import com.mekong.parts.common.exception.PartCounterSaleConflictException;
import com.mekong.parts.common.exception.ResourceNotFoundException;
import com.mekong.parts.dto.PageResponse;
import com.mekong.parts.dto.PartCommercialStatus;
import com.mekong.parts.dto.countersale.CounterSaleItemRequestDTO;
import com.mekong.parts.dto.countersale.CounterSalePreviewRequestDTO;
import com.mekong.parts.dto.countersale.CounterSalePreviewResponseDTO;
import com.mekong.parts.dto.countersale.CounterSaleResponseDTO;
import com.mekong.parts.dto.countersale.CounterSaleSummaryResponseDTO;
import com.mekong.parts.dto.countersale.CreateCounterSaleRequestDTO;
import com.mekong.parts.entity.Part;
import com.mekong.parts.entity.PartCounterSale;
import com.mekong.parts.entity.PartCounterSaleItem;
import com.mekong.parts.entity.PartInventory;
import com.mekong.parts.entity.PartStockTransaction;
import com.mekong.parts.repository.PartCounterSaleItemRepository;
import com.mekong.parts.repository.PartCounterSaleRepository;
import com.mekong.parts.repository.PartInventoryRepository;
import com.mekong.parts.repository.PartRepository;
import com.mekong.parts.repository.PartStockTransactionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.domain.PageRequest;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(classes = PartsServiceApplication.class)
@DisplayName("Integration Test: Nghiệp vụ Bán phụ tùng tại quầy (POS Counter Sales) trên PostgreSQL 17 Thật")
class PartCounterSalePostgresIT {

    @Autowired
    private PartCounterSaleService counterSaleService;

    @Autowired
    private PartRepository partRepository;

    @Autowired
    private PartInventoryRepository partInventoryRepository;

    @Autowired
    private PartCounterSaleRepository partCounterSaleRepository;

    @Autowired
    private PartCounterSaleItemRepository partCounterSaleItemRepository;

    @Autowired
    private PartStockTransactionRepository partStockTransactionRepository;

    private Part partA;
    private Part partB;
    private PartInventory invA;
    private PartInventory invB;
    private final UUID staffId = UUID.fromString("11111111-2222-3333-4444-555555555555");
    private final UUID customerId = UUID.fromString("66666666-7777-8888-9999-000000000000");

    @BeforeEach
    void setUp() {
        String uniqueSuffix = UUID.randomUUID().toString().substring(0, 8);

        partA = partRepository.save(Part.builder()
                .partNumber("POS-A-" + uniqueSuffix)
                .partName("Lọc dầu động cơ Toyota POS")
                .unit("Cái")
                .unitCost(new BigDecimal("120000.00"))
                .retailPrice(new BigDecimal("200000.00"))
                .warrantyMonths(6)
                .minSafetyStock(5)
                .build());

        invA = partInventoryRepository.save(PartInventory.builder()
                .partId(partA.getPartId())
                .warehouseLocation("MAIN_WAREHOUSE")
                .quantityOnHand(30)
                .quantityReserved(10) // available = 20
                .build());

        partB = partRepository.save(Part.builder()
                .partNumber("POS-B-" + uniqueSuffix)
                .partName("Bugi Iridium Lexus POS")
                .unit("Cái")
                .unitCost(new BigDecimal("250000.00"))
                .retailPrice(new BigDecimal("400000.00"))
                .warrantyMonths(12)
                .minSafetyStock(5)
                .build());

        invB = partInventoryRepository.save(PartInventory.builder()
                .partId(partB.getPartId())
                .warehouseLocation("MAIN_WAREHOUSE")
                .quantityOnHand(15)
                .quantityReserved(5) // available = 10
                .build());
    }

    @Test
    @DisplayName("1. Bán một phụ tùng: Lưu đầy đủ PartCounterSale, PartCounterSaleItem, PartStockTransaction và trừ on_hand")
    void testCreateSale_SinglePart_PersistedInDatabase() {
        CreateCounterSaleRequestDTO request = CreateCounterSaleRequestDTO.builder()
                .warehouseStaffId(staffId)
                .customerId(customerId)
                .notes("Bán lẻ cho khách hàng thân thiết")
                .items(List.of(new CounterSaleItemRequestDTO(partA.getPartId(), 5)))
                .build();

        CounterSaleResponseDTO response = counterSaleService.createSale(request);

        assertNotNull(response);
        assertNotNull(response.getSaleId());
        assertEquals(new BigDecimal("1000000.00"), response.getTotalAmount()); // 5 * 200,000

        // 1. Kiểm tra bản ghi PartCounterSale trong DB
        Optional<PartCounterSale> saleOpt = partCounterSaleRepository.findById(response.getSaleId());
        assertTrue(saleOpt.isPresent());
        PartCounterSale sale = saleOpt.get();
        assertEquals(response.getSaleNumber(), sale.getSaleNumber());
        assertEquals(staffId, sale.getWarehouseStaffId());
        assertEquals(customerId, sale.getCustomerId());
        assertEquals(new BigDecimal("1000000.00"), sale.getTotalAmount());

        // 2. Kiểm tra bản ghi chi tiết PartCounterSaleItem
        List<PartCounterSaleItem> items = partCounterSaleItemRepository.findByCounterSale_SaleId(sale.getSaleId());
        assertEquals(1, items.size());
        PartCounterSaleItem item = items.get(0);
        assertEquals(partA.getPartId(), item.getPartId());
        assertEquals(5, item.getQuantity());
        assertEquals(new BigDecimal("200000.00"), item.getUnitPrice());
        assertEquals(new BigDecimal("1000000.00"), item.getTotalPrice());

        // 3. Kiểm tra biến động tồn kho (on_hand giảm, reserved giữ nguyên)
        PartInventory updatedInv = partInventoryRepository.findByPartId(partA.getPartId()).orElseThrow();
        assertEquals(25, updatedInv.getQuantityOnHand()); // 30 - 5 = 25
        assertEquals(10, updatedInv.getQuantityReserved()); // Giữ nguyên 10!
        assertEquals(15, updatedInv.getQuantityAvailable()); // 25 - 10 = 15

        // 4. Kiểm tra lịch sử giao dịch part_stock_transactions (OUTBOUND_POS)
        List<PartStockTransaction> txs = partStockTransactionRepository.findByReferenceNumber(sale.getSaleNumber());
        assertEquals(1, txs.size());
        PartStockTransaction tx = txs.get(0);
        assertEquals(PartStockTransaction.TYPE_OUTBOUND_POS, tx.getTransactionType());
        assertEquals(partA.getPartId(), tx.getPartId());
        assertEquals(-5, tx.getQuantityChanged());
        assertEquals(25, tx.getBalanceQuantity());
        assertEquals(new BigDecimal("120000.00"), tx.getUnitCost());
        assertEquals(staffId, tx.getPerformedBy());
    }

    @Test
    @DisplayName("2. Bán nhiều phụ tùng trong một giao dịch: Tính tổng tiền đúng và trừ kho đồng thời")
    void testCreateSale_MultipleParts_AtomicExecution() {
        CreateCounterSaleRequestDTO request = CreateCounterSaleRequestDTO.builder()
                .warehouseStaffId(staffId)
                .customerId(customerId)
                .items(List.of(
                        new CounterSaleItemRequestDTO(partA.getPartId(), 4), // 4 * 200,000 = 800,000
                        new CounterSaleItemRequestDTO(partB.getPartId(), 3)  // 3 * 400,000 = 1,200,000
                ))
                .build();

        CounterSaleResponseDTO response = counterSaleService.createSale(request);
        assertEquals(new BigDecimal("2000000.00"), response.getTotalAmount()); // 800,000 + 1,200,000

        PartInventory invAUpdated = partInventoryRepository.findByPartId(partA.getPartId()).orElseThrow();
        PartInventory invBUpdated = partInventoryRepository.findByPartId(partB.getPartId()).orElseThrow();
        assertEquals(26, invAUpdated.getQuantityOnHand()); // 30 - 4 = 26
        assertEquals(12, invBUpdated.getQuantityOnHand()); // 15 - 3 = 12

        List<PartStockTransaction> txs = partStockTransactionRepository.findByReferenceNumber(response.getSaleNumber());
        assertEquals(2, txs.size());
    }

    @Test
    @DisplayName("3. All-or-Nothing Rollback: Khi 1 phụ tùng không đủ tồn khả dụng, toàn bộ giao dịch bị rollback")
    void testCreateSale_ShortageOnSecondPart_RollsBackAll() {
        // partA có available=20 (mua 5 -> đủ). partB có available=10 (mua 15 -> thiếu)
        CreateCounterSaleRequestDTO request = CreateCounterSaleRequestDTO.builder()
                .warehouseStaffId(staffId)
                .items(List.of(
                        new CounterSaleItemRequestDTO(partA.getPartId(), 5),
                        new CounterSaleItemRequestDTO(partB.getPartId(), 15) // Vượt quá available=10
                ))
                .build();

        assertThatThrownBy(() -> counterSaleService.createSale(request))
                .isInstanceOf(PartCounterSaleConflictException.class)
                .hasMessageContaining("không đủ tồn khả dụng");

        // Xác minh rollback: partA KHÔNG bị trừ tồn kho
        PartInventory invAAfter = partInventoryRepository.findByPartId(partA.getPartId()).orElseThrow();
        assertEquals(30, invAAfter.getQuantityOnHand());

        // Không có phiếu bán nào được tạo
        List<PartCounterSale> sales = partCounterSaleRepository.findAll();
        for (PartCounterSale s : sales) {
            List<PartCounterSaleItem> items = partCounterSaleItemRepository.findByCounterSale_SaleId(s.getSaleId());
            for (PartCounterSaleItem it : items) {
                assertNotEquals(partB.getPartId(), it.getPartId());
            }
        }
    }

    @Test
    @DisplayName("4. Bảo vệ hàng đã Reserve: Không được bán vượt quá (on_hand - reserved)")
    void testCreateSale_CannotSellReservedStock() {
        // partA có on_hand=30, reserved=10 => available=20.
        // Khách đòi mua 25 cái (tồn vật lý có 30 nhưng 10 cái đã dành cho xe xưởng)
        CreateCounterSaleRequestDTO request = CreateCounterSaleRequestDTO.builder()
                .warehouseStaffId(staffId)
                .items(List.of(new CounterSaleItemRequestDTO(partA.getPartId(), 25)))
                .build();

        assertThatThrownBy(() -> counterSaleService.createSale(request))
                .isInstanceOf(PartCounterSaleConflictException.class)
                .hasMessageContaining("không đủ tồn khả dụng");

        PartInventory invAAfter = partInventoryRepository.findByPartId(partA.getPartId()).orElseThrow();
        assertEquals(30, invAAfter.getQuantityOnHand());
        assertEquals(10, invAAfter.getQuantityReserved());
    }

    @Test
    @DisplayName("5. Khách vãng lai: Tạo phiếu bán thành công khi customerId là NULL")
    void testCreateSale_WalkInCustomer_NullCustomerId() {
        CreateCounterSaleRequestDTO request = CreateCounterSaleRequestDTO.builder()
                .warehouseStaffId(staffId)
                .customerId(null) // Khách vãng lai
                .items(List.of(new CounterSaleItemRequestDTO(partA.getPartId(), 2)))
                .build();

        CounterSaleResponseDTO response = counterSaleService.createSale(request);
        assertNotNull(response);
        assertNull(response.getCustomerId());

        PartCounterSale persistedSale = partCounterSaleRepository.findById(response.getSaleId()).orElseThrow();
        assertNull(persistedSale.getCustomerId());
    }

    @Test
    @DisplayName("6. Idempotency Replay: Gửi lại cùng requestId và cùng payload không trừ kho hai lần")
    void testCreateSale_IdempotentReplay_Postgres() {
        String reqId = "REQ-POS-IDEMP-" + UUID.randomUUID();
        CreateCounterSaleRequestDTO request = CreateCounterSaleRequestDTO.builder()
                .requestId(reqId)
                .warehouseStaffId(staffId)
                .customerId(customerId)
                .items(List.of(new CounterSaleItemRequestDTO(partA.getPartId(), 3)))
                .build();

        // Lần 1: Thành công
        CounterSaleResponseDTO firstCall = counterSaleService.createSale(request);
        assertNotNull(firstCall);

        PartInventory invAfter1 = partInventoryRepository.findByPartId(partA.getPartId()).orElseThrow();
        assertEquals(27, invAfter1.getQuantityOnHand()); // 30 - 3 = 27

        // Lần 2: Replay cùng requestId và cùng payload
        CounterSaleResponseDTO secondCall = counterSaleService.createSale(request);
        assertEquals(firstCall.getSaleId(), secondCall.getSaleId());
        assertEquals(firstCall.getSaleNumber(), secondCall.getSaleNumber());

        // Tồn kho KHÔNG bị trừ thêm lần nữa!
        PartInventory invAfter2 = partInventoryRepository.findByPartId(partA.getPartId()).orElseThrow();
        assertEquals(27, invAfter2.getQuantityOnHand());

        // Số lượng stock transaction chỉ đúng 1 bản ghi
        List<PartStockTransaction> txs = partStockTransactionRepository.findByReferenceNumber(firstCall.getSaleNumber());
        assertEquals(1, txs.size());
    }

    @Test
    @DisplayName("7. Idempotency Conflict: Cùng requestId nhưng khác payload ném lỗi HTTP 409")
    void testCreateSale_SameRequestIdDifferentPayload_ThrowsConflict() {
        String reqId = "REQ-POS-CONFLICT-" + UUID.randomUUID();
        CreateCounterSaleRequestDTO request1 = CreateCounterSaleRequestDTO.builder()
                .requestId(reqId)
                .warehouseStaffId(staffId)
                .items(List.of(new CounterSaleItemRequestDTO(partA.getPartId(), 2)))
                .build();

        counterSaleService.createSale(request1);

        // Request 2 gửi cùng requestId nhưng số lượng = 4
        CreateCounterSaleRequestDTO request2 = CreateCounterSaleRequestDTO.builder()
                .requestId(reqId)
                .warehouseStaffId(staffId)
                .items(List.of(new CounterSaleItemRequestDTO(partA.getPartId(), 4)))
                .build();

        assertThatThrownBy(() -> counterSaleService.createSale(request2))
                .isInstanceOf(PartCounterSaleConflictException.class)
                .hasMessageContaining("nội dung khác");
    }

    @Test
    @DisplayName("8. Preview giỏ hàng: Không thay đổi bất kỳ bản ghi nào trong database")
    void testPreviewSale_ReadOnly_NoDatabaseChanges() {
        CounterSalePreviewRequestDTO request = CounterSalePreviewRequestDTO.builder()
                .items(List.of(new CounterSaleItemRequestDTO(partA.getPartId(), 5)))
                .build();

        CounterSalePreviewResponseDTO preview = counterSaleService.previewSale(request);
        assertTrue(preview.isAllAvailable());
        assertEquals(new BigDecimal("1000000.00"), preview.getTotalAmount());

        // Kiểm tra tồn kho không đổi
        PartInventory invCheck = partInventoryRepository.findByPartId(partA.getPartId()).orElseThrow();
        assertEquals(30, invCheck.getQuantityOnHand());
        assertEquals(10, invCheck.getQuantityReserved());
    }

    @Test
    @DisplayName("9. Tra cứu danh sách có phân trang và tìm kiếm theo saleNumber")
    void testGetSales_PaginationAndFiltering() {
        CreateCounterSaleRequestDTO request = CreateCounterSaleRequestDTO.builder()
                .warehouseStaffId(staffId)
                .customerId(customerId)
                .items(List.of(new CounterSaleItemRequestDTO(partA.getPartId(), 1)))
                .build();

        CounterSaleResponseDTO created = counterSaleService.createSale(request);

        PageResponse<CounterSaleSummaryResponseDTO> page = counterSaleService.getSales(
                staffId, customerId, null, null, created.getSaleNumber(), PageRequest.of(0, 10));

        assertNotNull(page);
        assertThat(page.getContent()).isNotEmpty();
        assertEquals(created.getSaleId(), page.getContent().get(0).getSaleId());
    }
}
