package com.mekong.parts.service;

import com.mekong.parts.PartsServiceApplication;
import com.mekong.parts.dto.JobCardOutboundPreviewDTO;
import com.mekong.parts.dto.JobCardPartPreviewItemDTO;
import com.mekong.parts.dto.JobCardPartResponseDTO;
import com.mekong.parts.dto.JobCardPartStatus;
import com.mekong.parts.entity.JobCardPart;
import com.mekong.parts.entity.Part;
import com.mekong.parts.entity.PartInventory;
import com.mekong.parts.repository.JobCardPartRepository;
import com.mekong.parts.repository.PartInventoryRepository;
import com.mekong.parts.repository.PartRepository;
import com.mekong.parts.repository.PartStockTransactionRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(classes = PartsServiceApplication.class)
@AutoConfigureMockMvc
@DisplayName("Integration Test: Nghiệp vụ Tra cứu và Preview Stock Outbound trên PostgreSQL 17 Thật")
class JobCardOutboundIT {

    @Autowired
    private JobCardOutboundService jobCardOutboundService;

    @Autowired
    private JobCardPartRepository jobCardPartRepository;

    @Autowired
    private PartRepository partRepository;

    @Autowired
    private PartInventoryRepository partInventoryRepository;

    @Autowired
    private PartStockTransactionRepository partStockTransactionRepository;

    @Autowired
    private MockMvc mockMvc;

    private Part createTestPart(String prefix, BigDecimal unitCost, BigDecimal retailPrice, int safetyStock) {
        String uniqueCode = prefix + "-" + UUID.randomUUID().toString().substring(0, 8);
        return partRepository.saveAndFlush(Part.builder()
                .partNumber(uniqueCode)
                .partName("[IT Outbound] " + uniqueCode)
                .unit("Cái")
                .unitCost(unitCost)
                .retailPrice(retailPrice)
                .warrantyMonths((short) 12)
                .minSafetyStock(safetyStock)
                .build());
    }

    private PartInventory createTestInventory(UUID partId, String location, int onHand, int reserved) {
        return partInventoryRepository.saveAndFlush(PartInventory.builder()
                .partId(partId)
                .warehouseLocation(location)
                .quantityOnHand(onHand)
                .quantityReserved(reserved)
                .quantityAvailable(onHand - reserved)
                .build());
    }

    private JobCardPart createTestJobCardPart(UUID jobCardId, UUID partId, int requested, int issued,
                                              BigDecimal unitPrice, JobCardPartStatus status) {
        return jobCardPartRepository.saveAndFlush(JobCardPart.builder()
                .jobCardId(jobCardId)
                .partId(partId)
                .quantityRequested(requested)
                .quantityIssued(issued)
                .unitPrice(unitPrice)
                .status(status)
                .build());
    }

    @Test
    @Transactional
    @DisplayName("1. Tra cứu phụ tùng Job Card có nhiều dòng: trả về đầy đủ SKU, tên, số lượng và tổng tiền")
    void testJobCardWithMultipleParts_Lookup() {
        UUID jobCardId = UUID.randomUUID();

        Part p1 = createTestPart("JC-LOOKUP-1", new BigDecimal("100000.00"), new BigDecimal("150000.00"), 5);
        Part p2 = createTestPart("JC-LOOKUP-2", new BigDecimal("200000.00"), new BigDecimal("300000.00"), 5);

        createTestJobCardPart(jobCardId, p1.getPartId(), 2, 0, new BigDecimal("150000.00"), JobCardPartStatus.APPROVED);
        createTestJobCardPart(jobCardId, p2.getPartId(), 4, 1, new BigDecimal("300000.00"), JobCardPartStatus.APPROVED);

        List<JobCardPartResponseDTO> result = jobCardOutboundService.getJobCardParts(jobCardId);

        assertThat(result).hasSize(2);
        JobCardPartResponseDTO dto1 = result.stream()
                .filter(d -> d.getPartNumber().equals(p1.getPartNumber()))
                .findFirst().orElseThrow();
        assertThat(dto1.getQuantityRequested()).isEqualTo(2);
        assertThat(dto1.getTotalAmount()).isEqualByComparingTo("300000.00");

        JobCardPartResponseDTO dto2 = result.stream()
                .filter(d -> d.getPartNumber().equals(p2.getPartNumber()))
                .findFirst().orElseThrow();
        assertThat(dto2.getQuantityRequested()).isEqualTo(4);
        assertThat(dto2.getQuantityIssued()).isEqualTo(1);
        assertThat(dto2.getTotalAmount()).isEqualByComparingTo("1200000.00");
    }

    @Test
    @Transactional
    @DisplayName("2. Job Card không có dòng phụ tùng: trả về danh sách rỗng và preview an toàn")
    void testJobCardWithNoParts_ReturnsEmpty() {
        UUID emptyJobCardId = UUID.randomUUID();

        List<JobCardPartResponseDTO> items = jobCardOutboundService.getJobCardParts(emptyJobCardId);
        assertThat(items).isEmpty();

        JobCardOutboundPreviewDTO preview = jobCardOutboundService.previewOutbound(emptyJobCardId);
        assertThat(preview.getTotalItems()).isZero();
        assertThat(preview.getItems()).isEmpty();
        assertThat(preview.isAllSufficient()).isTrue();
        assertThat(preview.isCanProceedToIssue()).isFalse();
    }

    @Test
    @Transactional
    @DisplayName("3. Preview Outbound: Đủ tồn kho khả dụng (SUFFICIENT_STOCK) trên database thật")
    void testPreviewOutbound_SufficientStock() {
        UUID jobCardId = UUID.randomUUID();
        Part part = createTestPart("JC-SUFF", new BigDecimal("150000.00"), new BigDecimal("250000.00"), 5);
        createTestInventory(part.getPartId(), "KHO-OUT-01", 30, 5); // onHand=30, reserved=5 -> available=25

        createTestJobCardPart(jobCardId, part.getPartId(), 6, 0, new BigDecimal("250000.00"), JobCardPartStatus.APPROVED);

        JobCardOutboundPreviewDTO preview = jobCardOutboundService.previewOutbound(jobCardId);

        assertThat(preview.getTotalItems()).isEqualTo(1);
        assertThat(preview.getEligibleItemsCount()).isEqualTo(1);
        assertThat(preview.getSufficientItemsCount()).isEqualTo(1);
        assertThat(preview.getInsufficientItemsCount()).isZero();
        assertThat(preview.isAllSufficient()).isTrue();
        assertThat(preview.isCanProceedToIssue()).isTrue();

        JobCardPartPreviewItemDTO item = preview.getItems().get(0);
        assertThat(item.getFulfillmentStatus()).isEqualTo("SUFFICIENT_STOCK");
        assertThat(item.getCanFulfill()).isTrue();
        assertThat(item.getShortageQuantity()).isZero();
        assertThat(item.getQuantityOnHand()).isEqualTo(30);
        assertThat(item.getQuantityAvailable()).isEqualTo(25);
    }

    @Test
    @Transactional
    @DisplayName("4. Preview Outbound: Thiếu tồn kho (INSUFFICIENT_STOCK) tính chính xác lượng thiếu")
    void testPreviewOutbound_InsufficientStock() {
        UUID jobCardId = UUID.randomUUID();
        Part part = createTestPart("JC-INSUFF", new BigDecimal("150000.00"), new BigDecimal("250000.00"), 5);
        createTestInventory(part.getPartId(), "KHO-OUT-02", 10, 8); // onHand=10, reserved=8 -> available=2

        // Cần 6, đã cấp 1 -> còn cần 5. Khả dụng = 2 -> thiếu 3
        createTestJobCardPart(jobCardId, part.getPartId(), 6, 1, new BigDecimal("250000.00"), JobCardPartStatus.APPROVED);

        JobCardOutboundPreviewDTO preview = jobCardOutboundService.previewOutbound(jobCardId);

        assertThat(preview.getTotalItems()).isEqualTo(1);
        assertThat(preview.getEligibleItemsCount()).isEqualTo(1);
        assertThat(preview.getSufficientItemsCount()).isZero();
        assertThat(preview.getInsufficientItemsCount()).isEqualTo(1);
        assertThat(preview.isAllSufficient()).isFalse();

        JobCardPartPreviewItemDTO item = preview.getItems().get(0);
        assertThat(item.getFulfillmentStatus()).isEqualTo("INSUFFICIENT_STOCK");
        assertThat(item.getCanFulfill()).isFalse();
        assertThat(item.getQuantityRemaining()).isEqualTo(5);
        assertThat(item.getQuantityAvailable()).isEqualTo(2);
        assertThat(item.getShortageQuantity()).isEqualTo(3); // 5 - 2
    }

    @Test
    @Transactional
    @DisplayName("5. Preview Outbound: Dòng đã cấp phát đầy đủ (ALREADY_COMPLETED)")
    void testPreviewOutbound_AlreadyIssued() {
        UUID jobCardId = UUID.randomUUID();
        Part part = createTestPart("JC-COMPLETED", new BigDecimal("100000.00"), new BigDecimal("150000.00"), 5);
        createTestInventory(part.getPartId(), "KHO-OUT-03", 10, 0);

        createTestJobCardPart(jobCardId, part.getPartId(), 4, 4, new BigDecimal("150000.00"), JobCardPartStatus.ISSUED);

        JobCardOutboundPreviewDTO preview = jobCardOutboundService.previewOutbound(jobCardId);

        assertThat(preview.getTotalItems()).isEqualTo(1);
        assertThat(preview.getCompletedItemsCount()).isEqualTo(1);
        assertThat(preview.getEligibleItemsCount()).isZero();

        JobCardPartPreviewItemDTO item = preview.getItems().get(0);
        assertThat(item.getFulfillmentStatus()).isEqualTo("ALREADY_COMPLETED");
        assertThat(item.getCanFulfill()).isFalse();
        assertThat(item.getShortageQuantity()).isZero();
    }

    @Test
    @Transactional
    @DisplayName("6. Preview Outbound: Trạng thái không được phép cấp phát (DRAFT / WAITING_APPROVAL / RETURNED)")
    void testPreviewOutbound_NotAllowedStatus() {
        UUID jobCardId = UUID.randomUUID();
        Part part = createTestPart("JC-DRAFT", new BigDecimal("100000.00"), new BigDecimal("150000.00"), 5);
        createTestInventory(part.getPartId(), "KHO-OUT-04", 50, 0);

        createTestJobCardPart(jobCardId, part.getPartId(), 3, 0, new BigDecimal("150000.00"), JobCardPartStatus.DRAFT);

        JobCardOutboundPreviewDTO preview = jobCardOutboundService.previewOutbound(jobCardId);

        assertThat(preview.getTotalItems()).isEqualTo(1);
        assertThat(preview.getEligibleItemsCount()).isZero();

        JobCardPartPreviewItemDTO item = preview.getItems().get(0);
        assertThat(item.getFulfillmentStatus()).isEqualTo("NOT_ALLOWED_STATUS");
        assertThat(item.getCanFulfill()).isFalse();
        assertThat(item.getMessage()).contains("chưa được phép cấp phát");
    }

    @Test
    @Transactional
    @DisplayName("7. Preview Outbound: Tuyệt đối KHÔNG thay đổi dữ liệu database hay ghi lịch sử giao dịch")
    void testPreviewOutbound_DoesNotMutateDatabase() throws Exception {
        UUID jobCardId = UUID.randomUUID();
        Part part = createTestPart("JC-READONLY", new BigDecimal("100000.00"), new BigDecimal("150000.00"), 5);
        PartInventory inv = createTestInventory(part.getPartId(), "KHO-OUT-05", 20, 5);
        JobCardPart jcp = createTestJobCardPart(jobCardId, part.getPartId(), 5, 1, new BigDecimal("150000.00"), JobCardPartStatus.APPROVED);

        long txCountBefore = partStockTransactionRepository.count();

        // 1. Gọi trực tiếp Service preview
        jobCardOutboundService.previewOutbound(jobCardId);

        // 2. Gọi qua GET endpoint
        mockMvc.perform(get("/api/v1/parts/job-cards/{jobCardId}/preview", jobCardId))
                .andExpect(status().isOk());

        // 3. Gọi qua POST endpoint
        mockMvc.perform(post("/api/v1/parts/job-cards/{jobCardId}/preview", jobCardId)
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk());

        // Kiểm tra sau khi thực hiện:
        // a. Tồn kho giữ nguyên
        PartInventory invAfter = partInventoryRepository.findByPartId(part.getPartId()).orElseThrow();
        assertEquals(20, invAfter.getQuantityOnHand(), "quantityOnHand không được thay đổi khi preview");
        assertEquals(5, invAfter.getQuantityReserved(), "quantityReserved không được thay đổi khi preview");
        int actualAvail = invAfter.getQuantityAvailable() != null ? invAfter.getQuantityAvailable() : (invAfter.getQuantityOnHand() - invAfter.getQuantityReserved());
        assertEquals(15, actualAvail, "quantityAvailable không được thay đổi khi preview");

        // b. Dòng phụ tùng giữ nguyên
        JobCardPart jcpAfter = jobCardPartRepository.findById(jcp.getItemId()).orElseThrow();
        assertEquals(1, jcpAfter.getQuantityIssued(), "quantityIssued không được thay đổi khi preview");
        assertEquals(JobCardPartStatus.APPROVED, jcpAfter.getStatus(), "status không được thay đổi khi preview");

        // c. Không phát sinh bản ghi giao dịch trong part_stock_transactions
        long txCountAfter = partStockTransactionRepository.count();
        assertEquals(txCountBefore, txCountAfter, "Preview không được ghi bản ghi vào part_stock_transactions");
    }

    @Test
    @Transactional
    @DisplayName("8. REST API: GET danh sách và GET/POST preview hoạt động chuẩn qua MockMvc")
    void testJobCardOutboundEndpoints_ViaHttpMockMvc() throws Exception {
        UUID jobCardId = UUID.randomUUID();
        Part part = createTestPart("JC-HTTP", new BigDecimal("120000.00"), new BigDecimal("180000.00"), 5);
        createTestInventory(part.getPartId(), "KHO-OUT-06", 25, 0);
        createTestJobCardPart(jobCardId, part.getPartId(), 2, 0, new BigDecimal("180000.00"), JobCardPartStatus.APPROVED);

        // GET danh sách
        mockMvc.perform(get("/api/v1/parts/job-cards/{jobCardId}", jobCardId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].partNumber", is(part.getPartNumber())));

        // GET preview
        mockMvc.perform(get("/api/v1/parts/job-cards/{jobCardId}/preview", jobCardId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.allSufficient", is(true)))
                .andExpect(jsonPath("$.data.items[0].fulfillmentStatus", is("SUFFICIENT_STOCK")));

        // POST preview
        mockMvc.perform(post("/api/v1/parts/job-cards/{jobCardId}/preview", jobCardId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.allSufficient", is(true)));
    }
}
