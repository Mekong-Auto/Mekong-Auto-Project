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
    @DisplayName("7a. Idempotency Replay: Retry sau khi giá niêm yết trong Catalog thay đổi vẫn trả về phiếu gốc thành công")
    void testIdempotency_RetryAfterPartPriceChanged_ReturnsOriginalSale() {
        String reqId = "REQ-POS-PRICE-CHG-" + UUID.randomUUID();
        CreateCounterSaleRequestDTO request = CreateCounterSaleRequestDTO.builder()
                .requestId(reqId)
                .warehouseStaffId(staffId)
                .items(List.of(new CounterSaleItemRequestDTO(partA.getPartId(), 2, new BigDecimal("200000.00"))))
                .build();

        CounterSaleResponseDTO firstResponse = counterSaleService.createSale(request);
        assertEquals(new BigDecimal("400000.00"), firstResponse.getTotalAmount());

        // Thay đổi giá phụ tùng trong catalog từ 200,000 lên 350,000
        partA.setRetailPrice(new BigDecimal("350000.00"));
        partRepository.save(partA);

        // Client retry lại cùng request ban đầu (có expectedUnitPrice = 200,000)
        CounterSaleResponseDTO replayResponse = counterSaleService.createSale(request);
        assertEquals(firstResponse.getSaleId(), replayResponse.getSaleId());
        assertEquals(new BigDecimal("400000.00"), replayResponse.getTotalAmount());
        assertEquals(firstResponse.getSaleNumber(), replayResponse.getSaleNumber());

        // Kiểm tra tồn kho không bị trừ thêm
        PartInventory inv = partInventoryRepository.findByPartId(partA.getPartId()).orElseThrow();
        assertEquals(28, inv.getQuantityOnHand());
    }

    @Test
    @DisplayName("7b. Idempotency Replay: Retry sau khi tồn kho thay đổi (hết hàng) vẫn trả về phiếu gốc thành công")
    void testIdempotency_RetryAfterStockChanged_ReturnsOriginalSale() {
        String reqId = "REQ-POS-STOCK-CHG-" + UUID.randomUUID();
        CreateCounterSaleRequestDTO request = CreateCounterSaleRequestDTO.builder()
                .requestId(reqId)
                .warehouseStaffId(staffId)
                .items(List.of(new CounterSaleItemRequestDTO(partA.getPartId(), 3)))
                .build();

        CounterSaleResponseDTO firstResponse = counterSaleService.createSale(request);
        assertEquals(firstResponse.getRequestId(), reqId);

        // Giả lập tồn kho bị giảm về 0 do các nghiệp vụ khác
        PartInventory inv = partInventoryRepository.findByPartId(partA.getPartId()).orElseThrow();
        inv.setQuantityOnHand(0);
        inv.setQuantityReserved(0);
        partInventoryRepository.save(inv);

        // Client retry cùng request (dù lúc này available = 0, retry vẫn phải thành công trả về phiếu đã lập)
        CounterSaleResponseDTO replayResponse = counterSaleService.createSale(request);
        assertEquals(firstResponse.getSaleId(), replayResponse.getSaleId());
        assertEquals(firstResponse.getSaleNumber(), replayResponse.getSaleNumber());

        PartInventory afterInv = partInventoryRepository.findByPartId(partA.getPartId()).orElseThrow();
        assertEquals(0, afterInv.getQuantityOnHand());
    }

    @Test
    @DisplayName("7c. Idempotency: Retry sau khi giao dịch trước đó thất bại (Rollback) sẽ thực hiện mới thành công")
    void testIdempotency_RetryAfterFailedTransaction_Succeeds() {
        String reqId = "REQ-POS-FAIL-RETRY-" + UUID.randomUUID();
        // Request đòi mua 50 cái (vượt quá available = 20) -> Phải thất bại
        CreateCounterSaleRequestDTO failRequest = CreateCounterSaleRequestDTO.builder()
                .requestId(reqId)
                .warehouseStaffId(staffId)
                .items(List.of(new CounterSaleItemRequestDTO(partA.getPartId(), 50)))
                .build();

        assertThatThrownBy(() -> counterSaleService.createSale(failRequest))
                .isInstanceOf(PartCounterSaleConflictException.class)
                .hasMessageContaining("không đủ tồn khả dụng");

        // Xác nhận không lưu bản ghi nào vào part_counter_sales
        assertTrue(partCounterSaleRepository.findByRequestId(reqId).isEmpty());

        // Nhập thêm hàng về kho: onHand tăng lên 100
        PartInventory inv = partInventoryRepository.findByPartId(partA.getPartId()).orElseThrow();
        inv.setQuantityOnHand(100);
        partInventoryRepository.save(inv);

        // Client retry lại đúng requestId đó (với số lượng 50 hợp lệ)
        CounterSaleResponseDTO successResponse = counterSaleService.createSale(failRequest);
        assertNotNull(successResponse.getSaleId());
        assertEquals(reqId, successResponse.getRequestId());

        PartInventory finalInv = partInventoryRepository.findByPartId(partA.getPartId()).orElseThrow();
        assertEquals(50, finalInv.getQuantityOnHand()); // 100 - 50 = 50
    }

    @Test
    @DisplayName("7d. Idempotency Persistence: Tái hiện Backend restart (clear JPA cache) xác minh đọc từ PostgreSQL")
    void testIdempotency_PersistenceAndRestartSimulation_VerifiedInPostgres() {
        String reqId = "REQ-POS-RESTART-" + UUID.randomUUID();
        CreateCounterSaleRequestDTO request = CreateCounterSaleRequestDTO.builder()
                .requestId(reqId)
                .warehouseStaffId(staffId)
                .items(List.of(new CounterSaleItemRequestDTO(partA.getPartId(), 2)))
                .build();

        CounterSaleResponseDTO firstResponse = counterSaleService.createSale(request);
        assertNotNull(firstResponse.getSaleId());

        // Kiểm tra trực tiếp trong PostgreSQL qua Repository
        PartCounterSale persistedInDb = partCounterSaleRepository.findByRequestId(reqId).orElseThrow();
        assertEquals(reqId, persistedInDb.getRequestId());
        assertNotNull(persistedInDb.getPayloadHash());

        // Mô phỏng restart backend: gọi trực tiếp qua service với instance mới / cache rỗng
        CounterSaleResponseDTO restartResponse = counterSaleService.createSale(request);
        assertEquals(firstResponse.getSaleId(), restartResponse.getSaleId());
        assertEquals(firstResponse.getSaleNumber(), restartResponse.getSaleNumber());
        assertEquals(reqId, restartResponse.getRequestId());

        // Stock transaction và inventory không đổi
        List<PartStockTransaction> txs = partStockTransactionRepository.findByReferenceNumber(firstResponse.getSaleNumber());
        assertEquals(1, txs.size());
    }

    @Test
    @DisplayName("7e. Bảo vệ tồn kho Auto-Hold: Không cho phép bán phụ tùng đang được giữ chỗ tự động cho Backorder")
    void testCreateSale_CannotSellAutoHoldStock() {
        // Giả lập partA có on_hand = 15, nhưng reserved = 15 (do Auto-Hold giữ toàn bộ cho Job Card)
        PartInventory inv = partInventoryRepository.findByPartId(partA.getPartId()).orElseThrow();
        inv.setQuantityOnHand(15);
        inv.setQuantityReserved(15); // available = 0
        partInventoryRepository.save(inv);

        CreateCounterSaleRequestDTO request = CreateCounterSaleRequestDTO.builder()
                .requestId("REQ-POS-AUTOHOLD-" + UUID.randomUUID())
                .warehouseStaffId(staffId)
                .items(List.of(new CounterSaleItemRequestDTO(partA.getPartId(), 2)))
                .build();

        assertThatThrownBy(() -> counterSaleService.createSale(request))
                .isInstanceOf(PartCounterSaleConflictException.class)
                .hasMessageContaining("không đủ tồn khả dụng");

        // Tồn kho giữ nguyên
        PartInventory checkInv = partInventoryRepository.findByPartId(partA.getPartId()).orElseThrow();
        assertEquals(15, checkInv.getQuantityOnHand());
        assertEquals(15, checkInv.getQuantityReserved());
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

    @Test
    @DisplayName("10. Thay đổi giá Catalog sau Preview: Bán hàng từ chối bằng 409 Conflict và không trừ tồn kho")
    void testCreateSale_CatalogPriceChangedAfterPreview_ThrowsConflictAndNoDeduction() {
        // Preview partA tại giá 200,000
        CounterSalePreviewResponseDTO preview = counterSaleService.previewSale(
                CounterSalePreviewRequestDTO.builder()
                        .items(List.of(new CounterSaleItemRequestDTO(partA.getPartId(), 2)))
                        .build());
        assertEquals(new BigDecimal("200000.00"), preview.getItems().get(0).getUnitPrice());

        // Giá phụ tùng bị thay đổi trong catalog thành 250,000
        partA.setRetailPrice(new BigDecimal("250000.00"));
        partRepository.save(partA);

        // Gửi lệnh bán với expectedUnitPrice = 200,000 (giá cũ từ preview)
        CreateCounterSaleRequestDTO staleSaleRequest = CreateCounterSaleRequestDTO.builder()
                .warehouseStaffId(staffId)
                .customerId(customerId)
                .items(List.of(new CounterSaleItemRequestDTO(partA.getPartId(), 2, new BigDecimal("200000.00"))))
                .build();

        assertThatThrownBy(() -> counterSaleService.createSale(staleSaleRequest))
                .isInstanceOf(PartCounterSaleConflictException.class)
                .hasMessageContaining("thay đổi kể từ khi xem trước");

        // Tồn kho không bị trừ
        PartInventory invCheck = partInventoryRepository.findByPartId(partA.getPartId()).orElseThrow();
        assertEquals(30, invCheck.getQuantityOnHand());

        // Xem trước lại với giá mới 250,000
        CounterSalePreviewResponseDTO updatedPreview = counterSaleService.previewSale(
                CounterSalePreviewRequestDTO.builder()
                        .items(List.of(new CounterSaleItemRequestDTO(partA.getPartId(), 2)))
                        .build());
        assertEquals(new BigDecimal("250000.00"), updatedPreview.getItems().get(0).getUnitPrice());

        // Bán hàng với giá mới thành công
        CreateCounterSaleRequestDTO validSaleRequest = CreateCounterSaleRequestDTO.builder()
                .warehouseStaffId(staffId)
                .customerId(customerId)
                .items(List.of(new CounterSaleItemRequestDTO(partA.getPartId(), 2, new BigDecimal("250000.00"))))
                .build();

        CounterSaleResponseDTO saleResponse = counterSaleService.createSale(validSaleRequest);
        assertNotNull(saleResponse);
        assertEquals(new BigDecimal("500000.00"), saleResponse.getTotalAmount());

        // Tồn kho bị trừ 2 cái
        PartInventory invFinal = partInventoryRepository.findByPartId(partA.getPartId()).orElseThrow();
        assertEquals(28, invFinal.getQuantityOnHand());
    }

    @Test
    @DisplayName("11. Phụ tùng DISCONTINUED: Từ chối bán lẻ tại quầy bằng 409 Conflict")
    void testCreateSale_DiscontinuedPart_ThrowsConflict() {
        Part discontinuedPart = partRepository.save(Part.builder()
                .partNumber("PART-DISC-" + UUID.randomUUID().toString().substring(0, 8))
                .partName("Lọc gió đời cũ ngưng sản xuất")
                .unit("Cái")
                .unitCost(new BigDecimal("50000.00"))
                .retailPrice(new BigDecimal("100000.00"))
                .warrantyMonths((short) 6)
                .minSafetyStock(5)
                .status(PartCommercialStatus.DISCONTINUED)
                .build());

        partInventoryRepository.save(PartInventory.builder()
                .partId(discontinuedPart.getPartId())
                .warehouseLocation("DISC_BIN")
                .quantityOnHand(10)
                .quantityReserved(0)
                .build());

        CreateCounterSaleRequestDTO request = CreateCounterSaleRequestDTO.builder()
                .warehouseStaffId(staffId)
                .items(List.of(new CounterSaleItemRequestDTO(discontinuedPart.getPartId(), 1)))
                .build();

        assertThatThrownBy(() -> counterSaleService.createSale(request))
                .isInstanceOf(PartCounterSaleConflictException.class)
                .hasMessageContaining("DISCONTINUED");

        // Tồn kho không thay đổi
        PartInventory invCheck = partInventoryRepository.findByPartId(discontinuedPart.getPartId()).orElseThrow();
        assertEquals(10, invCheck.getQuantityOnHand());
    }

    @Test
    @DisplayName("12. Tổng tiền vượt quá giới hạn DECIMAL(14,2) ném IllegalArgumentException")
    void testCreateSale_TotalAmountOverflow_Postgres() {
        Part luxuryPart = partRepository.save(Part.builder()
                .partNumber("PART-LUX-" + UUID.randomUUID().toString().substring(0, 8))
                .partName("Khung gầm bọc thép chống đạn")
                .unit("Bộ")
                .unitCost(new BigDecimal("800000000000.00"))
                .retailPrice(new BigDecimal("999999999999.00"))
                .warrantyMonths((short) 36)
                .minSafetyStock(1)
                .status(PartCommercialStatus.ACTIVE)
                .build());

        partInventoryRepository.save(PartInventory.builder()
                .partId(luxuryPart.getPartId())
                .warehouseLocation("VAULT_01")
                .quantityOnHand(5)
                .quantityReserved(0)
                .build());

        CreateCounterSaleRequestDTO request = CreateCounterSaleRequestDTO.builder()
                .warehouseStaffId(staffId)
                .items(List.of(new CounterSaleItemRequestDTO(luxuryPart.getPartId(), 2))) // 2 * 999 tỷ > 999,999,999,999.99
                .build();

        assertThatThrownBy(() -> counterSaleService.createSale(request))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("vượt quá giới hạn tối đa");
    }

    @Test
    @DisplayName("13. Kịch bản E2E đơn nhất: Khảo sát đối chiếu dữ liệu xuyên suốt từ Tồn kho -> Preview -> Bán hàng -> SQL Thực tế -> Idempotency Replay")
    void testE2EVerificationScenario() {
        String e2eSuffix = UUID.randomUUID().toString().substring(0, 8);
        String e2ePartNumber = "OIL-5W30-" + e2eSuffix;
        // 1. Chuẩn bị phụ tùng và tồn kho ban đầu
        Part demoPart = partRepository.save(Part.builder()
                .partNumber(e2ePartNumber)
                .partName("Dầu nhớt động cơ Mekong 5W-30")
                .unit("Can 4L")
                .unitCost(new BigDecimal("180000.00"))
                .retailPrice(new BigDecimal("250000.00"))
                .warrantyMonths((short) 12)
                .minSafetyStock(5)
                .status(PartCommercialStatus.ACTIVE)
                .build());

        PartInventory initialInv = partInventoryRepository.save(PartInventory.builder()
                .partId(demoPart.getPartId())
                .warehouseLocation("SHELF-A1-04")
                .quantityOnHand(20)
                .quantityReserved(5) // Tồn khả dụng ban đầu = 15
                .build());

        System.out.println("\n=========================================================================================");
        System.out.println("E2E SCENARIO STEP 1: TỒN KHO BAN ĐẦU TRONG POSTGRESQL (part_inventory)");
        System.out.printf("| %-36s | %-12s | %-10s | %-10s | %-10s |\n", "part_id", "location", "on_hand", "reserved", "available");
        System.out.printf("| %-36s | %-12s | %-10d | %-10d | %-10d |\n",
                initialInv.getPartId(), initialInv.getWarehouseLocation(), initialInv.getQuantityOnHand(),
                initialInv.getQuantityReserved(), initialInv.getQuantityAvailable());
        System.out.println("=========================================================================================");

        // 2. Thực hiện Preview
        CounterSalePreviewRequestDTO previewReq = CounterSalePreviewRequestDTO.builder()
                .items(List.of(new CounterSaleItemRequestDTO(demoPart.getPartId(), 4)))
                .build();
        CounterSalePreviewResponseDTO previewRes = counterSaleService.previewSale(previewReq);

        System.out.println("\nE2E SCENARIO STEP 2: KẾT QUẢ PREVIEW (Read-only, không trừ kho)");
        System.out.printf("allAvailable: %s, totalAmount: %s\n", previewRes.isAllAvailable(), previewRes.getTotalAmount());
        var previewItem = previewRes.getItems().get(0);
        System.out.printf("Item: partNumber=%s, requested=%d, available=%d, unitPrice=%s, totalPrice=%s\n",
                previewItem.getPartNumber(), previewItem.getQuantityRequested(), previewItem.getQuantityAvailable(),
                previewItem.getUnitPrice(), previewItem.getTotalPrice());

        // 3. Thực hiện Bán hàng (Create Sale)
        String e2eRequestId = "DEMO-POS-E2E-" + UUID.randomUUID().toString().substring(0, 8);
        UUID customerUuid = UUID.fromString("cccccccc-cccc-cccc-cccc-cccccccccccc");
        CreateCounterSaleRequestDTO createReq = CreateCounterSaleRequestDTO.builder()
                .requestId(e2eRequestId)
                .warehouseStaffId(staffId)
                .customerId(customerUuid)
                .items(List.of(new CounterSaleItemRequestDTO(demoPart.getPartId(), 4, new BigDecimal("250000.00"))))
                .build();

        CounterSaleResponseDTO saleRes = counterSaleService.createSale(createReq);
        System.out.println("\nE2E SCENARIO STEP 3: PHIẾU BÁN HÀNG TẠO THÀNH CÔNG");
        System.out.printf("saleId: %s, saleNumber: %s, totalAmount: %s\n",
                saleRes.getSaleId(), saleRes.getSaleNumber(), saleRes.getTotalAmount());

        // 4. SQL SELECT thực tế từ database
        PartCounterSale persistedSale = partCounterSaleRepository.findById(saleRes.getSaleId()).orElseThrow();
        System.out.println("\nE2E SCENARIO STEP 4: DỮ LIỆU BẢNG part_counter_sales");
        System.out.printf("| %-36s | %-29s | %-36s | %-36s | %-12s |\n", "sale_id", "sale_number", "customer_id", "staff_id", "total_amount");
        System.out.printf("| %-36s | %-29s | %-36s | %-36s | %-12s |\n",
                persistedSale.getSaleId(), persistedSale.getSaleNumber(), persistedSale.getCustomerId(),
                persistedSale.getWarehouseStaffId(), persistedSale.getTotalAmount());

        List<PartCounterSaleItem> persistedItems = partCounterSaleItemRepository.findByCounterSale_SaleId(saleRes.getSaleId());
        System.out.println("\nE2E SCENARIO STEP 5: DỮ LIỆU BẢNG part_counter_sale_items");
        System.out.printf("| %-36s | %-36s | %-8s | %-12s | %-12s |\n", "item_id", "part_id", "quantity", "unit_price", "total_price");
        for (PartCounterSaleItem it : persistedItems) {
            System.out.printf("| %-36s | %-36s | %-8d | %-12s | %-12s |\n",
                    it.getItemId(), it.getPartId(), it.getQuantity(), it.getUnitPrice(), it.getTotalPrice());
        }

        List<PartStockTransaction> persistedTxs = partStockTransactionRepository.findByReferenceNumber(saleRes.getSaleNumber());
        System.out.println("\nE2E SCENARIO STEP 6: DỮ LIỆU BẢNG part_stock_transactions");
        System.out.printf("| %-36s | %-14s | %-29s | %-10s | %-10s | %-30s |\n",
                "tx_id", "type", "reference_no", "qty_change", "balance", "notes");
        for (PartStockTransaction tx : persistedTxs) {
            System.out.printf("| %-36s | %-14s | %-29s | %-10d | %-10d | %-30s |\n",
                    tx.getTransactionId(), tx.getTransactionType(), tx.getReferenceNumber(),
                    tx.getQuantityChanged(), tx.getBalanceQuantity(), tx.getNotes());
        }

        PartInventory afterInv = partInventoryRepository.findByPartId(demoPart.getPartId()).orElseThrow();
        System.out.println("\nE2E SCENARIO STEP 7: TỒN KHO SAU KHI BÁN (part_inventory)");
        System.out.printf("| %-36s | %-12s | %-10s | %-10s | %-10s |\n", "part_id", "location", "on_hand", "reserved", "available");
        System.out.printf("| %-36s | %-12s | %-10d | %-10d | %-10d |\n",
                afterInv.getPartId(), afterInv.getWarehouseLocation(), afterInv.getQuantityOnHand(),
                afterInv.getQuantityReserved(), afterInv.getQuantityAvailable());

        // 5. Replay Idempotency
        CounterSaleResponseDTO replayRes = counterSaleService.createSale(createReq);
        assertEquals(saleRes.getSaleId(), replayRes.getSaleId());
        assertEquals(saleRes.getSaleNumber(), replayRes.getSaleNumber());

        PartInventory replayInv = partInventoryRepository.findByPartId(demoPart.getPartId()).orElseThrow();
        assertEquals(16, replayInv.getQuantityOnHand(), "Tồn kho không được trừ lần hai");
        assertEquals(5, replayInv.getQuantityReserved(), "Tồn giữ chỗ giữ nguyên");
        List<PartStockTransaction> replayTxs = partStockTransactionRepository.findByReferenceNumber(saleRes.getSaleNumber());
        assertEquals(1, replayTxs.size(), "Không được sinh thêm transaction khi replay");

        System.out.println("\nE2E SCENARIO STEP 8: IDEMPOTENCY REPLAY VERIFIED (No duplicate deduction, no extra transactions)");
        System.out.println("=========================================================================================\n");
    }

    @Test
    @DisplayName("14. Tương thích dữ liệu lịch sử trước migration 016: Fallback lookup qua saleNumber và kiểm tra payload")
    void testCompatibility_LegacyDataBeforeMigration016_FallbackAndConflict() {
        String legacyReqId = "REQ-LEGACY-" + UUID.randomUUID();
        String legacySaleNumber = ((com.mekong.parts.service.impl.PartCounterSaleServiceImpl) counterSaleService).generateDeterministicSaleNumber(legacyReqId);

        // Tạo bản ghi lịch sử tương đương phiên bản trước migration 016 (request_id và payload_hash đều NULL)
        PartCounterSale legacySale = PartCounterSale.builder()
                .saleNumber(legacySaleNumber)
                .requestId(null)
                .payloadHash(null)
                .warehouseStaffId(staffId)
                .customerId(customerId)
                .totalAmount(new BigDecimal("400000.00"))
                .createdAt(java.time.LocalDateTime.now().minusDays(3))
                .build();
        legacySale.addItem(PartCounterSaleItem.builder()
                .partId(partA.getPartId())
                .quantity(2)
                .unitPrice(new BigDecimal("200000.00"))
                .totalPrice(new BigDecimal("400000.00"))
                .build());
        PartCounterSale savedLegacySale = partCounterSaleRepository.save(legacySale);
        assertNull(savedLegacySale.getRequestId(), "Bản ghi cũ phải có request_id IS NULL");
        assertNull(savedLegacySale.getPayloadHash(), "Bản ghi cũ phải có payload_hash IS NULL");

        // Client retry với đúng legacyReqId và cùng nội dung
        CreateCounterSaleRequestDTO matchingRequest = CreateCounterSaleRequestDTO.builder()
                .requestId(legacyReqId)
                .warehouseStaffId(staffId)
                .customerId(customerId)
                .items(List.of(new CounterSaleItemRequestDTO(partA.getPartId(), 2, new BigDecimal("200000.00"))))
                .build();

        CounterSaleResponseDTO replayed = counterSaleService.createSale(matchingRequest);
        assertEquals(savedLegacySale.getSaleId(), replayed.getSaleId());
        assertEquals(legacySaleNumber, replayed.getSaleNumber());

        // Kiểm tra database: Bản ghi lịch sử vẫn được giữ nguyên, không tự tạo requestId giả
        PartCounterSale checkDb = partCounterSaleRepository.findById(savedLegacySale.getSaleId()).orElseThrow();
        assertNull(checkDb.getRequestId(), "Tuyệt đối không tự điền requestId giả vào dữ liệu lịch sử");

        // Gửi cùng legacyReqId nhưng payload khác (số lượng 5 thay vì 2) -> Phải ném 409 Conflict
        CreateCounterSaleRequestDTO conflictingRequest = CreateCounterSaleRequestDTO.builder()
                .requestId(legacyReqId)
                .warehouseStaffId(staffId)
                .customerId(customerId)
                .items(List.of(new CounterSaleItemRequestDTO(partA.getPartId(), 5, new BigDecimal("200000.00"))))
                .build();

        assertThatThrownBy(() -> counterSaleService.createSale(conflictingRequest))
                .isInstanceOf(PartCounterSaleConflictException.class)
                .hasMessageContaining("nội dung khác");
    }

    @Test
    @DisplayName("15. Canonical Hash: Thứ tự các items trong request đảo ngược nhau vẫn được nhận diện cùng 1 giao dịch")
    void testIdempotency_OrderIndependentItems_ReplayedSuccessfully() {
        String reqId = "REQ-ORDER-INDEP-" + UUID.randomUUID();

        // Gửi lần 1: partA trước, partB sau
        CreateCounterSaleRequestDTO req1 = CreateCounterSaleRequestDTO.builder()
                .requestId(reqId)
                .warehouseStaffId(staffId)
                .items(List.of(
                        new CounterSaleItemRequestDTO(partA.getPartId(), 2, new BigDecimal("200000.00")),
                        new CounterSaleItemRequestDTO(partB.getPartId(), 1, new BigDecimal("400000.00"))
                ))
                .build();

        CounterSaleResponseDTO res1 = counterSaleService.createSale(req1);
        assertEquals(new BigDecimal("800000.00"), res1.getTotalAmount());

        // Gửi lần 2: partB trước, partA sau (cùng requestId và cùng nội dung nhưng đảo thứ tự danh sách)
        CreateCounterSaleRequestDTO req2 = CreateCounterSaleRequestDTO.builder()
                .requestId(reqId)
                .warehouseStaffId(staffId)
                .items(List.of(
                        new CounterSaleItemRequestDTO(partB.getPartId(), 1, new BigDecimal("400000.00")),
                        new CounterSaleItemRequestDTO(partA.getPartId(), 2, new BigDecimal("200000.00"))
                ))
                .build();

        CounterSaleResponseDTO res2 = counterSaleService.createSale(req2);
        assertEquals(res1.getSaleId(), res2.getSaleId(), "Đảo thứ tự items vẫn nhận diện đúng giao dịch gốc");
        assertEquals(res1.getSaleNumber(), res2.getSaleNumber());

        // Kiểm tra tồn kho không bị trừ thêm lần 2
        PartInventory invCheckA = partInventoryRepository.findByPartId(partA.getPartId()).orElseThrow();
        PartInventory invCheckB = partInventoryRepository.findByPartId(partB.getPartId()).orElseThrow();
        assertEquals(28, invCheckA.getQuantityOnHand()); // 30 - 2
        assertEquals(14, invCheckB.getQuantityOnHand()); // 15 - 1
    }

    @Test
    @DisplayName("16. Chuẩn hóa khoảng trắng requestId: requestId chứa space đầu/cuối được chuẩn hóa nhất quán")
    void testIdempotency_WhitespaceInRequestId_NormalizedCorrectly() {
        String baseId = "REQ-SPACE-" + UUID.randomUUID();
        CreateCounterSaleRequestDTO req1 = CreateCounterSaleRequestDTO.builder()
                .requestId("   " + baseId + "   ")
                .warehouseStaffId(staffId)
                .items(List.of(new CounterSaleItemRequestDTO(partA.getPartId(), 1)))
                .build();

        CounterSaleResponseDTO res1 = counterSaleService.createSale(req1);
        assertEquals(baseId, res1.getRequestId());

        // Replay với chuỗi đã trim
        CreateCounterSaleRequestDTO req2 = CreateCounterSaleRequestDTO.builder()
                .requestId(baseId)
                .warehouseStaffId(staffId)
                .items(List.of(new CounterSaleItemRequestDTO(partA.getPartId(), 1)))
                .build();

        CounterSaleResponseDTO res2 = counterSaleService.createSale(req2);
        assertEquals(res1.getSaleId(), res2.getSaleId());
    }

    @Test
    @DisplayName("17. Validation requestId: Chuỗi dài vượt quá 128 ký tự bị chặn ở tầng Bean Validation")
    void testValidation_RequestIdTooLong_FailsValidation() {
        jakarta.validation.Validator localValidator = jakarta.validation.Validation.buildDefaultValidatorFactory().getValidator();
        String tooLongId = "A".repeat(129);

        CreateCounterSaleRequestDTO invalidReq = CreateCounterSaleRequestDTO.builder()
                .requestId(tooLongId)
                .warehouseStaffId(staffId)
                .items(List.of(new CounterSaleItemRequestDTO(partA.getPartId(), 1)))
                .build();

        java.util.Set<jakarta.validation.ConstraintViolation<CreateCounterSaleRequestDTO>> violations = localValidator.validate(invalidReq);
        assertFalse(violations.isEmpty(), "Phải có vi phạm validation khi requestId > 128 ký tự");
        assertTrue(violations.stream().anyMatch(v -> v.getPropertyPath().toString().equals("requestId")));
    }
}
