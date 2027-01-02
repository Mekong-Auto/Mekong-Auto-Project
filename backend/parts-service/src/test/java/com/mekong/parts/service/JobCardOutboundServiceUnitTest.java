package com.mekong.parts.service;

import com.mekong.parts.dto.JobCardOutboundPreviewDTO;
import com.mekong.parts.dto.JobCardPartPreviewItemDTO;
import com.mekong.parts.dto.JobCardPartResponseDTO;
import com.mekong.parts.dto.JobCardPartStatus;
import com.mekong.parts.dto.PartReservationStatus;
import com.mekong.parts.dto.ReservationPartResponse;
import com.mekong.parts.entity.PartReservation;
import com.mekong.parts.entity.PartReservationItem;
import com.mekong.parts.entity.JobCardPart;
import com.mekong.parts.entity.Part;
import com.mekong.parts.entity.PartInventory;
import com.mekong.parts.repository.JobCardPartRepository;
import com.mekong.parts.repository.PartInventoryRepository;
import com.mekong.parts.repository.PartRepository;
import com.mekong.parts.service.impl.JobCardOutboundServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import java.util.Optional;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("JobCardOutboundService Unit Tests")
class JobCardOutboundServiceUnitTest {

    @Mock
    private JobCardPartRepository jobCardPartRepository;

    @Mock
    private PartRepository partRepository;

    @Mock
    private PartInventoryRepository partInventoryRepository;

    @Mock
    private com.mekong.parts.repository.PartReservationRepository partReservationRepository;

    @Mock
    private com.mekong.parts.repository.PartReservationItemRepository partReservationItemRepository;

    @Mock
    private com.mekong.parts.repository.PartStockTransactionRepository partStockTransactionRepository;

    @Mock
    private com.mekong.parts.repository.PartOutboundIssueRepository partOutboundIssueRepository;

    @Mock
    private com.mekong.parts.repository.PartOutboundIssueItemRepository partOutboundIssueItemRepository;

    private JobCardOutboundServiceImpl outboundService;

    @BeforeEach
    void setUp() {
        outboundService = new JobCardOutboundServiceImpl(
                jobCardPartRepository,
                partRepository,
                partInventoryRepository,
                partReservationRepository,
                partReservationItemRepository,
                partStockTransactionRepository,
                partOutboundIssueRepository,
                partOutboundIssueItemRepository
        );
    }

    @Test
    @DisplayName("Tra cứu phụ tùng Job Card: trả về danh sách đầy đủ SKU, tên và tổng tiền")
    void testGetJobCardParts_Success() {
        UUID jobCardId = UUID.randomUUID();
        UUID partId = UUID.randomUUID();
        UUID itemId = UUID.randomUUID();

        JobCardPart jcp = JobCardPart.builder()
                .itemId(itemId)
                .jobCardId(jobCardId)
                .partId(partId)
                .quantityRequested(4)
                .quantityIssued(1)
                .unitPrice(new BigDecimal("150000.00"))
                .status(JobCardPartStatus.APPROVED)
                .build();

        Part part = new Part();
        part.setPartId(partId);
        part.setPartNumber("PT-TEST-001");
        part.setPartName("Lọc dầu động cơ Corolla Cross");
        part.setUnit("Cái");

        when(jobCardPartRepository.findByJobCardIdOrderByItemIdAsc(jobCardId)).thenReturn(List.of(jcp));
        when(partRepository.findAllById(List.of(partId))).thenReturn(List.of(part));

        List<JobCardPartResponseDTO> result = outboundService.getJobCardParts(jobCardId);

        assertThat(result).hasSize(1);
        JobCardPartResponseDTO dto = result.get(0);
        assertThat(dto.getItemId()).isEqualTo(itemId);
        assertThat(dto.getJobCardId()).isEqualTo(jobCardId);
        assertThat(dto.getPartId()).isEqualTo(partId);
        assertThat(dto.getPartNumber()).isEqualTo("PT-TEST-001");
        assertThat(dto.getPartName()).isEqualTo("Lọc dầu động cơ Corolla Cross");
        assertThat(dto.getUnit()).isEqualTo("Cái");
        assertThat(dto.getQuantityRequested()).isEqualTo(4);
        assertThat(dto.getQuantityIssued()).isEqualTo(1);
        assertThat(dto.getUnitPrice()).isEqualByComparingTo("150000.00");
        assertThat(dto.getTotalAmount()).isEqualByComparingTo("600000.00"); // 150.000 * 4
        assertThat(dto.getStatus()).isEqualTo(JobCardPartStatus.APPROVED);
    }

    @Test
    @DisplayName("Tra cứu phụ tùng Job Card: trả về danh sách rỗng khi Job Card chưa có phụ tùng")
    void testGetJobCardParts_EmptyList() {
        UUID jobCardId = UUID.randomUUID();
        when(jobCardPartRepository.findByJobCardIdOrderByItemIdAsc(jobCardId)).thenReturn(Collections.emptyList());

        List<JobCardPartResponseDTO> result = outboundService.getJobCardParts(jobCardId);

        assertThat(result).isEmpty();
        verifyNoInteractions(partRepository);
    }

    @Test
    @DisplayName("Tra cứu phụ tùng Job Card: ném ngoại lệ khi jobCardId bị null")
    void testGetJobCardParts_NullJobCardId_ThrowsException() {
        assertThatThrownBy(() -> outboundService.getJobCardParts(null))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("jobCardId không được để trống");
    }

    @Test
    @DisplayName("Preview Outbound: Job Card rỗng trả về preview an toàn với totalItems = 0")
    void testPreviewOutbound_EmptyJobCard() {
        UUID jobCardId = UUID.randomUUID();
        when(jobCardPartRepository.findByJobCardIdOrderByItemIdAsc(jobCardId)).thenReturn(Collections.emptyList());

        JobCardOutboundPreviewDTO preview = outboundService.previewOutbound(jobCardId);

        assertThat(preview.getJobCardId()).isEqualTo(jobCardId);
        assertThat(preview.getTotalItems()).isZero();
        assertThat(preview.getEligibleItemsCount()).isZero();
        assertThat(preview.isAllSufficient()).isTrue();
        assertThat(preview.isCanProceedToIssue()).isFalse();
        assertThat(preview.getItems()).isEmpty();
        assertThat(preview.getNote()).contains("chưa có phụ tùng/vật tư");
    }

    @Test
    @DisplayName("Preview Outbound: Đủ tồn kho khả dụng (SUFFICIENT_STOCK)")
    void testPreviewOutbound_SufficientStock() {
        UUID jobCardId = UUID.randomUUID();
        UUID partId = UUID.randomUUID();

        JobCardPart jcp = JobCardPart.builder()
                .itemId(UUID.randomUUID())
                .jobCardId(jobCardId)
                .partId(partId)
                .quantityRequested(5)
                .quantityIssued(0)
                .unitPrice(new BigDecimal("200000.00"))
                .status(JobCardPartStatus.APPROVED)
                .build();

        Part part = new Part();
        part.setPartId(partId);
        part.setPartNumber("PT-TEST-002");
        part.setPartName("Bugi Iridium");
        part.setUnit("Cái");

        PartInventory pi = PartInventory.builder()
                .partId(partId)
                .warehouseLocation("KHO-A-01")
                .quantityOnHand(20)
                .quantityReserved(5)
                .quantityAvailable(15)
                .build();

        when(jobCardPartRepository.findByJobCardIdOrderByItemIdAsc(jobCardId)).thenReturn(List.of(jcp));
        when(partRepository.findAllById(List.of(partId))).thenReturn(List.of(part));
        when(partInventoryRepository.findByPartIdIn(List.of(partId))).thenReturn(List.of(pi));

        JobCardOutboundPreviewDTO preview = outboundService.previewOutbound(jobCardId);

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
        assertThat(item.getQuantityRemaining()).isEqualTo(5);
        assertThat(item.getQuantityAvailable()).isEqualTo(15);
        assertThat(item.getMessage()).contains("Đủ tồn kho khả dụng");
    }

    @Test
    @DisplayName("Preview Outbound: Thiếu tồn kho (INSUFFICIENT_STOCK) tính đúng shortageQuantity")
    void testPreviewOutbound_InsufficientStock() {
        UUID jobCardId = UUID.randomUUID();
        UUID partId = UUID.randomUUID();

        JobCardPart jcp = JobCardPart.builder()
                .itemId(UUID.randomUUID())
                .jobCardId(jobCardId)
                .partId(partId)
                .quantityRequested(10)
                .quantityIssued(2) // còn cần 8
                .unitPrice(new BigDecimal("350000.00"))
                .status(JobCardPartStatus.APPROVED)
                .build();

        Part part = new Part();
        part.setPartId(partId);
        part.setPartNumber("PT-TEST-003");
        part.setPartName("Má phanh trước");
        part.setUnit("Bộ");

        PartInventory pi = PartInventory.builder()
                .partId(partId)
                .warehouseLocation("KHO-A-02")
                .quantityOnHand(5)
                .quantityReserved(2)
                .quantityAvailable(3)
                .build(); // Khả dụng chỉ có 3, cần 8 -> thiếu 5

        when(jobCardPartRepository.findByJobCardIdOrderByItemIdAsc(jobCardId)).thenReturn(List.of(jcp));
        when(partRepository.findAllById(List.of(partId))).thenReturn(List.of(part));
        when(partInventoryRepository.findByPartIdIn(List.of(partId))).thenReturn(List.of(pi));

        JobCardOutboundPreviewDTO preview = outboundService.previewOutbound(jobCardId);

        assertThat(preview.getTotalItems()).isEqualTo(1);
        assertThat(preview.getEligibleItemsCount()).isEqualTo(1);
        assertThat(preview.getSufficientItemsCount()).isZero();
        assertThat(preview.getInsufficientItemsCount()).isEqualTo(1);
        assertThat(preview.isAllSufficient()).isFalse();
        assertThat(preview.isCanProceedToIssue()).isFalse();

        JobCardPartPreviewItemDTO item = preview.getItems().get(0);
        assertThat(item.getFulfillmentStatus()).isEqualTo("INSUFFICIENT_STOCK");
        assertThat(item.getCanFulfill()).isFalse();
        assertThat(item.getShortageQuantity()).isEqualTo(5); // 8 - 3
        assertThat(item.getQuantityRemaining()).isEqualTo(8);
        assertThat(item.getQuantityAvailable()).isEqualTo(3);
        assertThat(item.getMessage()).contains("Thiếu 5 Bộ trong kho");
    }

    @Test
    @DisplayName("Preview Outbound: Phụ tùng đã cấp phát đầy đủ (ALREADY_COMPLETED)")
    void testPreviewOutbound_AlreadyCompleted() {
        UUID jobCardId = UUID.randomUUID();
        UUID partId = UUID.randomUUID();

        JobCardPart jcp = JobCardPart.builder()
                .itemId(UUID.randomUUID())
                .jobCardId(jobCardId)
                .partId(partId)
                .quantityRequested(4)
                .quantityIssued(4) // đã xuất đủ
                .unitPrice(new BigDecimal("100000.00"))
                .status(JobCardPartStatus.ISSUED)
                .build();

        Part part = new Part();
        part.setPartId(partId);
        part.setPartNumber("PT-TEST-004");
        part.setPartName("Gioăng cao su");
        part.setUnit("Cái");

        when(jobCardPartRepository.findByJobCardIdOrderByItemIdAsc(jobCardId)).thenReturn(List.of(jcp));
        when(partRepository.findAllById(List.of(partId))).thenReturn(List.of(part));
        when(partInventoryRepository.findByPartIdIn(List.of(partId))).thenReturn(Collections.emptyList());

        JobCardOutboundPreviewDTO preview = outboundService.previewOutbound(jobCardId);

        assertThat(preview.getTotalItems()).isEqualTo(1);
        assertThat(preview.getCompletedItemsCount()).isEqualTo(1);
        assertThat(preview.getEligibleItemsCount()).isZero();

        JobCardPartPreviewItemDTO item = preview.getItems().get(0);
        assertThat(item.getFulfillmentStatus()).isEqualTo("ALREADY_COMPLETED");
        assertThat(item.getCanFulfill()).isFalse();
        assertThat(item.getShortageQuantity()).isZero();
        assertThat(item.getMessage()).contains("đã được cấp phát đầy đủ");
    }

    @Test
    @DisplayName("Preview Outbound: Trạng thái chưa được phép cấp phát (NOT_ALLOWED_STATUS với DRAFT / WAITING_APPROVAL)")
    void testPreviewOutbound_StatusNotAllowed() {
        UUID jobCardId = UUID.randomUUID();
        UUID partId = UUID.randomUUID();

        JobCardPart jcp = JobCardPart.builder()
                .itemId(UUID.randomUUID())
                .jobCardId(jobCardId)
                .partId(partId)
                .quantityRequested(2)
                .quantityIssued(0)
                .unitPrice(new BigDecimal("80000.00"))
                .status(JobCardPartStatus.DRAFT) // Chưa duyệt
                .build();

        Part part = new Part();
        part.setPartId(partId);
        part.setPartNumber("PT-TEST-005");
        part.setPartName("Bóng đèn xi nhan");
        part.setUnit("Cái");

        when(jobCardPartRepository.findByJobCardIdOrderByItemIdAsc(jobCardId)).thenReturn(List.of(jcp));
        when(partRepository.findAllById(List.of(partId))).thenReturn(List.of(part));
        when(partInventoryRepository.findByPartIdIn(List.of(partId))).thenReturn(Collections.emptyList());

        JobCardOutboundPreviewDTO preview = outboundService.previewOutbound(jobCardId);

        assertThat(preview.getTotalItems()).isEqualTo(1);
        assertThat(preview.getEligibleItemsCount()).isZero();

        JobCardPartPreviewItemDTO item = preview.getItems().get(0);
        assertThat(item.getFulfillmentStatus()).isEqualTo("NOT_ALLOWED_STATUS");
        assertThat(item.getCanFulfill()).isFalse();
        assertThat(item.getMessage()).contains("chưa được phép cấp phát");
    }

    @Test
    @DisplayName("Preview Outbound: Tổng hợp nhiều dòng với trạng thái khác nhau (Đủ, Thiếu, Đã cấp, Chưa duyệt)")
    void testPreviewOutbound_MixedScenario() {
        UUID jobCardId = UUID.randomUUID();
        UUID partId1 = UUID.randomUUID();
        UUID partId2 = UUID.randomUUID();
        UUID partId3 = UUID.randomUUID();
        UUID partId4 = UUID.randomUUID();

        JobCardPart item1 = JobCardPart.builder().itemId(UUID.randomUUID()).jobCardId(jobCardId).partId(partId1)
                .quantityRequested(2).quantityIssued(0).unitPrice(BigDecimal.TEN).status(JobCardPartStatus.APPROVED).build();
        JobCardPart item2 = JobCardPart.builder().itemId(UUID.randomUUID()).jobCardId(jobCardId).partId(partId2)
                .quantityRequested(10).quantityIssued(0).unitPrice(BigDecimal.TEN).status(JobCardPartStatus.APPROVED).build();
        JobCardPart item3 = JobCardPart.builder().itemId(UUID.randomUUID()).jobCardId(jobCardId).partId(partId3)
                .quantityRequested(1).quantityIssued(1).unitPrice(BigDecimal.TEN).status(JobCardPartStatus.ISSUED).build();
        JobCardPart item4 = JobCardPart.builder().itemId(UUID.randomUUID()).jobCardId(jobCardId).partId(partId4)
                .quantityRequested(5).quantityIssued(0).unitPrice(BigDecimal.TEN).status(JobCardPartStatus.WAITING_APPROVAL).build();

        PartInventory pi1 = PartInventory.builder()
                .partId(partId1).warehouseLocation("KHO-A").quantityOnHand(5).quantityReserved(0).quantityAvailable(5).build(); // Đủ
        PartInventory pi2 = PartInventory.builder()
                .partId(partId2).warehouseLocation("KHO-B").quantityOnHand(2).quantityReserved(0).quantityAvailable(2).build(); // Thiếu

        when(jobCardPartRepository.findByJobCardIdOrderByItemIdAsc(jobCardId)).thenReturn(List.of(item1, item2, item3, item4));
        when(partRepository.findAllById(any())).thenReturn(Collections.emptyList());
        when(partInventoryRepository.findByPartIdIn(any())).thenReturn(List.of(pi1, pi2));

        JobCardOutboundPreviewDTO preview = outboundService.previewOutbound(jobCardId);

        assertThat(preview.getTotalItems()).isEqualTo(4);
        assertThat(preview.getEligibleItemsCount()).isEqualTo(2); // item1 & item2
        assertThat(preview.getSufficientItemsCount()).isEqualTo(1); // item1
        assertThat(preview.getInsufficientItemsCount()).isEqualTo(1); // item2
        assertThat(preview.getCompletedItemsCount()).isEqualTo(1); // item3
        assertThat(preview.isAllSufficient()).isFalse(); // do còn item2 bị thiếu
        assertThat(preview.isCanProceedToIssue()).isTrue(); // có ít nhất 1 dòng đủ hàng có thể xuất trước
    }

    @Test
    @DisplayName("Preview Outbound: Không có bản ghi tồn kho thì mặc định khả dụng = 0 và thiếu hàng")
    void testPreviewOutbound_NoInventoryRecord_DefaultsToInsufficient() {
        UUID jobCardId = UUID.randomUUID();
        UUID partId = UUID.randomUUID();

        JobCardPart jcp = JobCardPart.builder()
                .itemId(UUID.randomUUID())
                .jobCardId(jobCardId)
                .partId(partId)
                .quantityRequested(3)
                .quantityIssued(0)
                .unitPrice(BigDecimal.TEN)
                .status(JobCardPartStatus.APPROVED)
                .build();

        when(jobCardPartRepository.findByJobCardIdOrderByItemIdAsc(jobCardId)).thenReturn(List.of(jcp));
        when(partRepository.findAllById(List.of(partId))).thenReturn(Collections.emptyList());
        when(partInventoryRepository.findByPartIdIn(List.of(partId))).thenReturn(Collections.emptyList());

        JobCardOutboundPreviewDTO preview = outboundService.previewOutbound(jobCardId);

        JobCardPartPreviewItemDTO item = preview.getItems().get(0);
        assertThat(item.getQuantityOnHand()).isZero();
        assertThat(item.getQuantityAvailable()).isZero();
        assertThat(item.getShortageQuantity()).isEqualTo(3);
        assertThat(item.getFulfillmentStatus()).isEqualTo("INSUFFICIENT_STOCK");
        assertThat(item.getCanFulfill()).isFalse();
    }

    // ==========================================
    // TESTS CHO TASK V03B: RESERVE ALL-OR-NOTHING
    // ==========================================

    @Test
    @DisplayName("Reserve Job Card Parts: Thành công tất cả phụ tùng (All-or-Nothing), tăng tồn reserved, giữ nguyên on-hand")
    void testReserveJobCardParts_Success() {
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        int version = 1;

        UUID partId1 = UUID.fromString("00000000-0000-0000-0000-000000000001");
        UUID partId2 = UUID.fromString("00000000-0000-0000-0000-000000000002");

        Part part1 = Part.builder().partId(partId1).partNumber("OIL-5W30").partName("Nhớt").unit("LITRE").unitCost(BigDecimal.TEN).retailPrice(BigDecimal.valueOf(15)).build();
        Part part2 = Part.builder().partId(partId2).partNumber("FILTER-01").partName("Lọc dầu").unit("PIECE").unitCost(BigDecimal.TEN).retailPrice(BigDecimal.valueOf(15)).build();

        PartInventory inv1 = PartInventory.builder().inventoryId(1).partId(partId1).warehouseLocation("KHO-A").quantityOnHand(20).quantityReserved(5).build();
        PartInventory inv2 = PartInventory.builder().inventoryId(2).partId(partId2).warehouseLocation("KHO-A").quantityOnHand(10).quantityReserved(2).build();

        when(partReservationRepository.findByQuotationIdAndQuotationVersion(quotationId, version)).thenReturn(java.util.Optional.empty());
        when(partReservationRepository.findByQuotationIdAndStatus(quotationId, com.mekong.parts.dto.PartReservationStatus.ACTIVE)).thenReturn(Collections.emptyList());
        when(partReservationRepository.findByJobCardIdAndStatus(jobCardId, com.mekong.parts.dto.PartReservationStatus.ACTIVE)).thenReturn(Collections.emptyList());

        when(partRepository.findByPartNumber("OIL-5W30")).thenReturn(java.util.Optional.of(part1));
        when(partRepository.findByPartNumber("FILTER-01")).thenReturn(java.util.Optional.of(part2));

        when(partInventoryRepository.findByPartIdForUpdate(partId1)).thenReturn(java.util.Optional.of(inv1));
        when(partInventoryRepository.findByPartIdForUpdate(partId2)).thenReturn(java.util.Optional.of(inv2));

        when(partReservationRepository.save(any(com.mekong.parts.entity.PartReservation.class)))
                .thenAnswer(inv -> {
                    com.mekong.parts.entity.PartReservation r = inv.getArgument(0);
                    r.setReservationId(UUID.randomUUID());
                    int idx = 1;
                    for (com.mekong.parts.entity.PartReservationItem it : r.getItems()) {
                        it.setItemId(UUID.randomUUID());
                    }
                    return r;
                });

        com.mekong.parts.dto.PartReservationRequestDTO request = com.mekong.parts.dto.PartReservationRequestDTO.builder()
                .quotationId(quotationId)
                .quotationVersion(version)
                .items(List.of(
                        new com.mekong.parts.dto.PartReservationItemRequestDTO("OIL-5W30", 4),
                        new com.mekong.parts.dto.PartReservationItemRequestDTO("FILTER-01", 1)
                ))
                .notes("Giữ phụ tùng đợt 1")
                .build();

        com.mekong.parts.dto.PartReservationResponseDTO response = outboundService.reserveJobCardParts(jobCardId, request);

        assertThat(response).isNotNull();
        assertThat(response.getJobCardId()).isEqualTo(jobCardId);
        assertThat(response.getQuotationId()).isEqualTo(quotationId);
        assertThat(response.getQuotationVersion()).isEqualTo(version);
        assertThat(response.getStatus()).isEqualTo(com.mekong.parts.dto.PartReservationStatus.ACTIVE);
        assertThat(response.getTotalItems()).isEqualTo(2);
        assertThat(response.getTotalQuantity()).isEqualTo(5);

        // Kiểm tra tồn kho được cập nhật: reserved tăng, on-hand không đổi
        assertThat(inv1.getQuantityReserved()).isEqualTo(9); // 5 + 4
        assertThat(inv1.getQuantityOnHand()).isEqualTo(20);  // Giữ nguyên 20
        assertThat(inv2.getQuantityReserved()).isEqualTo(3); // 2 + 1
        assertThat(inv2.getQuantityOnHand()).isEqualTo(10);  // Giữ nguyên 10

        verify(partInventoryRepository).save(inv1);
        verify(partInventoryRepository).save(inv2);
        verify(partReservationRepository).save(any(com.mekong.parts.entity.PartReservation.class));
    }

    @Test
    @DisplayName("Reserve Job Card Parts: Quy tắc All-or-Nothing, 1 món thiếu thì không giữ món nào, ném 409 kèm shortages")
    void testReserveJobCardParts_AllOrNothing_ThrowsConflict() {
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();

        UUID partId1 = UUID.fromString("00000000-0000-0000-0000-000000000001");
        UUID partId2 = UUID.fromString("00000000-0000-0000-0000-000000000002");

        Part part1 = Part.builder().partId(partId1).partNumber("OIL-5W30").partName("Nhớt").unit("LITRE").build();
        Part part2 = Part.builder().partId(partId2).partNumber("FILTER-01").partName("Lọc dầu").unit("PIECE").build();

        // inv1 đủ: onHand 20, reserved 5 -> available 15 (cần 4 -> ĐỦ)
        PartInventory inv1 = PartInventory.builder().inventoryId(1).partId(partId1).quantityOnHand(20).quantityReserved(5).build();
        // inv2 THIẾU: onHand 2, reserved 1 -> available 1 (cần 3 -> THIẾU 2)
        PartInventory inv2 = PartInventory.builder().inventoryId(2).partId(partId2).quantityOnHand(2).quantityReserved(1).build();

        when(partReservationRepository.findByQuotationIdAndQuotationVersion(quotationId, 1)).thenReturn(java.util.Optional.empty());
        when(partReservationRepository.findByQuotationIdAndStatus(quotationId, com.mekong.parts.dto.PartReservationStatus.ACTIVE)).thenReturn(Collections.emptyList());
        when(partReservationRepository.findByJobCardIdAndStatus(jobCardId, com.mekong.parts.dto.PartReservationStatus.ACTIVE)).thenReturn(Collections.emptyList());

        when(partRepository.findByPartNumber("OIL-5W30")).thenReturn(java.util.Optional.of(part1));
        when(partRepository.findByPartNumber("FILTER-01")).thenReturn(java.util.Optional.of(part2));

        when(partInventoryRepository.findByPartIdForUpdate(partId1)).thenReturn(java.util.Optional.of(inv1));
        when(partInventoryRepository.findByPartIdForUpdate(partId2)).thenReturn(java.util.Optional.of(inv2));

        com.mekong.parts.dto.PartReservationRequestDTO request = com.mekong.parts.dto.PartReservationRequestDTO.builder()
                .quotationId(quotationId)
                .quotationVersion(1)
                .items(List.of(
                        new com.mekong.parts.dto.PartReservationItemRequestDTO("OIL-5W30", 4),
                        new com.mekong.parts.dto.PartReservationItemRequestDTO("FILTER-01", 3)
                ))
                .build();

        assertThatThrownBy(() -> outboundService.reserveJobCardParts(jobCardId, request))
                .isInstanceOf(com.mekong.parts.common.exception.PartReservationConflictException.class)
                .satisfies(ex -> {
                    com.mekong.parts.common.exception.PartReservationConflictException conflictEx = (com.mekong.parts.common.exception.PartReservationConflictException) ex;
                    assertThat(conflictEx.getMessage()).contains("All-or-Nothing");
                    assertThat(conflictEx.getConflictData()).isNotNull();
                    assertThat(conflictEx.getConflictData().getShortages()).hasSize(1);
                    assertThat(conflictEx.getConflictData().getShortages().get(0).getPartNumber()).isEqualTo("FILTER-01");
                    assertThat(conflictEx.getConflictData().getShortages().get(0).getShortageQuantity()).isEqualTo(2);
                });

        // Bảo đảm KHÔNG có tồn kho nào bị lưu hay thay đổi (inv1 vẫn giữ nguyên 5)
        assertThat(inv1.getQuantityReserved()).isEqualTo(5);
        assertThat(inv2.getQuantityReserved()).isEqualTo(1);
        org.mockito.Mockito.verify(partInventoryRepository, org.mockito.Mockito.never()).save(any());
        org.mockito.Mockito.verify(partReservationRepository, org.mockito.Mockito.never()).save(any());
    }

    @Test
    @DisplayName("Reserve Job Card Parts: Idempotency Retry cùng quotationVersion trả về reservation cũ mà không tăng tồn")
    void testReserveJobCardParts_IdempotentRetry_ReturnsExisting() {
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        UUID reservationId = UUID.randomUUID();
        UUID partId = UUID.randomUUID();

        com.mekong.parts.entity.PartReservation existing = com.mekong.parts.entity.PartReservation.builder()
                .reservationId(reservationId)
                .jobCardId(jobCardId)
                .quotationId(quotationId)
                .quotationVersion(1)
                .status(com.mekong.parts.dto.PartReservationStatus.ACTIVE)
                .createdAt(LocalDateTime.now())
                .notes("Bản ghi trước đó")
                .build();

        com.mekong.parts.entity.PartReservationItem existingItem = com.mekong.parts.entity.PartReservationItem.builder()
                .itemId(UUID.randomUUID())
                .reservation(existing)
                .partId(partId)
                .partNumber("OIL-5W30")
                .quantityReserved(4)
                .createdAt(LocalDateTime.now())
                .build();

        when(partReservationRepository.findByQuotationIdAndQuotationVersion(quotationId, 1))
                .thenReturn(java.util.Optional.of(existing));
        when(partReservationItemRepository.findByReservationReservationId(reservationId))
                .thenReturn(List.of(existingItem));
        when(partRepository.findAllById(List.of(partId)))
                .thenReturn(List.of(Part.builder().partId(partId).partNumber("OIL-5W30").partName("Nhớt").unit("LITRE").build()));
        when(partInventoryRepository.findByPartIdIn(List.of(partId)))
                .thenReturn(List.of(PartInventory.builder().partId(partId).quantityOnHand(20).quantityReserved(4).build()));

        com.mekong.parts.dto.PartReservationRequestDTO request = com.mekong.parts.dto.PartReservationRequestDTO.builder()
                .quotationId(quotationId)
                .quotationVersion(1)
                .items(List.of(new com.mekong.parts.dto.PartReservationItemRequestDTO("OIL-5W30", 4)))
                .build();

        com.mekong.parts.dto.PartReservationResponseDTO response = outboundService.reserveJobCardParts(jobCardId, request);

        assertThat(response).isNotNull();
        assertThat(response.getReservationId()).isEqualTo(reservationId);
        assertThat(response.getTotalQuantity()).isEqualTo(4);

        // Xác nhận không gọi khóa hoặc lưu tồn mới
        org.mockito.Mockito.verify(partInventoryRepository, org.mockito.Mockito.never()).findByPartIdForUpdate(any());
        org.mockito.Mockito.verify(partInventoryRepository, org.mockito.Mockito.never()).save(any());
    }

    @Test
    @DisplayName("Reserve Job Card Parts: Yêu cầu version cũ đến muộn hơn version đang ACTIVE thì báo lỗi 409")
    void testReserveJobCardParts_OlderVersionLateArrival_Throws409() {
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();

        com.mekong.parts.entity.PartReservation oldActive = com.mekong.parts.entity.PartReservation.builder()
                .reservationId(UUID.randomUUID())
                .jobCardId(jobCardId)
                .quotationId(quotationId)
                .quotationVersion(2)
                .status(com.mekong.parts.dto.PartReservationStatus.ACTIVE)
                .build();

        when(partReservationRepository.findByQuotationIdAndQuotationVersion(quotationId, 1))
                .thenReturn(java.util.Optional.empty());
        when(partReservationRepository.findByJobCardIdAndStatus(jobCardId, com.mekong.parts.dto.PartReservationStatus.ACTIVE))
                .thenReturn(List.of(oldActive));
        when(partReservationRepository.findByQuotationIdAndStatus(quotationId, com.mekong.parts.dto.PartReservationStatus.ACTIVE))
                .thenReturn(List.of(oldActive));

        com.mekong.parts.dto.PartReservationRequestDTO request = com.mekong.parts.dto.PartReservationRequestDTO.builder()
                .quotationId(quotationId)
                .quotationVersion(1)
                .items(List.of(new com.mekong.parts.dto.PartReservationItemRequestDTO("OIL-5W30", 4)))
                .build();

        assertThatThrownBy(() -> outboundService.reserveJobCardParts(jobCardId, request))
                .isInstanceOf(com.mekong.parts.common.exception.PartReservationConflictException.class)
                .hasMessageContaining("cũ hơn phiên bản đang hoạt động (2)");
    }

    @Test
    @DisplayName("Reserve Job Card Parts: Thay thế nguyên tử thành công (Atomic Replacement V1 -> V2)")
    void testReserveJobCardParts_AtomicReplacement_Success() {
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();

        UUID partIdA = UUID.fromString("11111111-1111-1111-1111-111111111111");
        UUID partIdB = UUID.fromString("22222222-2222-2222-2222-222222222222");
        UUID partIdC = UUID.fromString("33333333-3333-3333-3333-333333333333");

        Part partA = Part.builder().partId(partIdA).partNumber("PART-A").partName("Phụ tùng A").unit("Cái").build();
        Part partB = Part.builder().partId(partIdB).partNumber("PART-B").partName("Phụ tùng B").unit("Cái").build();
        Part partC = Part.builder().partId(partIdC).partNumber("PART-C").partName("Phụ tùng C").unit("Cái").build();

        PartInventory invA = PartInventory.builder().inventoryId(1).partId(partIdA).quantityOnHand(20).quantityReserved(5).build();
        PartInventory invB = PartInventory.builder().inventoryId(2).partId(partIdB).quantityOnHand(15).quantityReserved(2).build();
        PartInventory invC = PartInventory.builder().inventoryId(3).partId(partIdC).quantityOnHand(10).quantityReserved(0).build();

        // V1 đang ACTIVE: Part A (5), Part B (2)
        UUID resIdV1 = UUID.randomUUID();
        com.mekong.parts.entity.PartReservation resV1 = com.mekong.parts.entity.PartReservation.builder()
                .reservationId(resIdV1)
                .jobCardId(jobCardId)
                .quotationId(quotationId)
                .quotationVersion(1)
                .status(com.mekong.parts.dto.PartReservationStatus.ACTIVE)
                .build();

        com.mekong.parts.entity.PartReservationItem itemV1A = com.mekong.parts.entity.PartReservationItem.builder()
                .reservation(resV1).partId(partIdA).partNumber("PART-A").quantityReserved(5).quantityIssued(0).build();
        com.mekong.parts.entity.PartReservationItem itemV1B = com.mekong.parts.entity.PartReservationItem.builder()
                .reservation(resV1).partId(partIdB).partNumber("PART-B").quantityReserved(2).quantityIssued(0).build();

        when(partReservationRepository.findByQuotationIdAndQuotationVersion(quotationId, 2)).thenReturn(java.util.Optional.empty());
        when(partReservationRepository.findByJobCardIdAndStatus(jobCardId, com.mekong.parts.dto.PartReservationStatus.ACTIVE)).thenReturn(List.of(resV1));
        when(partReservationRepository.findByQuotationIdAndStatus(quotationId, com.mekong.parts.dto.PartReservationStatus.ACTIVE)).thenReturn(List.of(resV1));
        when(partReservationItemRepository.findByReservationReservationId(resIdV1)).thenReturn(List.of(itemV1A, itemV1B));

        when(partRepository.findByPartNumber("PART-A")).thenReturn(java.util.Optional.of(partA));
        when(partRepository.findByPartNumber("PART-B")).thenReturn(java.util.Optional.of(partB));
        when(partRepository.findByPartNumber("PART-C")).thenReturn(java.util.Optional.of(partC));

        when(partInventoryRepository.findByPartIdForUpdate(partIdA)).thenReturn(java.util.Optional.of(invA));
        when(partInventoryRepository.findByPartIdForUpdate(partIdB)).thenReturn(java.util.Optional.of(invB));
        when(partInventoryRepository.findByPartIdForUpdate(partIdC)).thenReturn(java.util.Optional.of(invC));

        when(partReservationRepository.save(any(com.mekong.parts.entity.PartReservation.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        // Request V2: Part A (3), Part C (4)
        com.mekong.parts.dto.PartReservationRequestDTO request = com.mekong.parts.dto.PartReservationRequestDTO.builder()
                .quotationId(quotationId)
                .quotationVersion(2)
                .items(List.of(
                        new com.mekong.parts.dto.PartReservationItemRequestDTO("PART-A", 3),
                        new com.mekong.parts.dto.PartReservationItemRequestDTO("PART-C", 4)
                ))
                .notes("Thay thế V1 bằng V2")
                .build();

        com.mekong.parts.dto.PartReservationResponseDTO response = outboundService.reserveJobCardParts(jobCardId, request);

        assertThat(response).isNotNull();
        assertThat(response.getQuotationVersion()).isEqualTo(2);
        assertThat(response.getStatus()).isEqualTo(com.mekong.parts.dto.PartReservationStatus.ACTIVE);
        assertThat(response.getTotalItems()).isEqualTo(2);
        assertThat(response.getTotalQuantity()).isEqualTo(7);

        // V1 bị hủy sang CANCELLED
        assertThat(resV1.getStatus()).isEqualTo(com.mekong.parts.dto.PartReservationStatus.CANCELLED);
        assertThat(resV1.getNotes()).contains("Thay thế bởi phiên bản 2");

        // Kiểm tra tồn kho sau thay thế
        assertThat(invA.getQuantityReserved()).isEqualTo(3); // 5 -> 3
        assertThat(invB.getQuantityReserved()).isEqualTo(0); // 2 -> 0
        assertThat(invC.getQuantityReserved()).isEqualTo(4); // 0 -> 4
    }

    @Test
    @DisplayName("Reserve Job Card Parts: Thay thế khi V1 đã xuất kho một phần -> Báo lỗi 409 conflict rõ ràng")
    void testReserveJobCardParts_AtomicReplacement_PartialIssue_Throws409() {
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();

        UUID partIdA = UUID.randomUUID();
        UUID resIdV1 = UUID.randomUUID();
        com.mekong.parts.entity.PartReservation resV1 = com.mekong.parts.entity.PartReservation.builder()
                .reservationId(resIdV1)
                .jobCardId(jobCardId)
                .quotationId(quotationId)
                .quotationVersion(1)
                .status(com.mekong.parts.dto.PartReservationStatus.ACTIVE)
                .build();

        com.mekong.parts.entity.PartReservationItem itemV1A = com.mekong.parts.entity.PartReservationItem.builder()
                .reservation(resV1).partId(partIdA).partNumber("PART-A").quantityReserved(5).quantityIssued(2).build(); // Đã xuất 2 cái

        when(partReservationRepository.findByQuotationIdAndQuotationVersion(quotationId, 2)).thenReturn(java.util.Optional.empty());
        when(partReservationRepository.findByJobCardIdAndStatus(jobCardId, com.mekong.parts.dto.PartReservationStatus.ACTIVE)).thenReturn(List.of(resV1));
        when(partReservationRepository.findByQuotationIdAndStatus(quotationId, com.mekong.parts.dto.PartReservationStatus.ACTIVE)).thenReturn(List.of(resV1));
        when(partReservationItemRepository.findByReservationReservationId(resIdV1)).thenReturn(List.of(itemV1A));

        com.mekong.parts.dto.PartReservationRequestDTO request = com.mekong.parts.dto.PartReservationRequestDTO.builder()
                .quotationId(quotationId)
                .quotationVersion(2)
                .items(List.of(new com.mekong.parts.dto.PartReservationItemRequestDTO("PART-A", 4)))
                .build();

        assertThatThrownBy(() -> outboundService.reserveJobCardParts(jobCardId, request))
                .isInstanceOf(com.mekong.parts.common.exception.PartReservationConflictException.class)
                .hasMessageContaining("quantity_issued > 0");
    }

    @Test
    @DisplayName("Reserve Job Card Parts: Chống Deadlock bằng thứ tự khóa canonical (partId tăng dần)")
    void testReserveJobCardParts_DeadlockPrevention_CanonicalPartIdLockOrder() {
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();

        // Part B có UUID nhỏ hơn Part A
        UUID partIdSmaller = UUID.fromString("11111111-0000-0000-0000-000000000000");
        UUID partIdLarger  = UUID.fromString("22222222-0000-0000-0000-000000000000");

        Part partSmaller = Part.builder().partId(partIdSmaller).partNumber("PART-B").partName("B").unit("Cái").build();
        Part partLarger  = Part.builder().partId(partIdLarger).partNumber("PART-A").partName("A").unit("Cái").build();

        PartInventory invSmaller = PartInventory.builder().inventoryId(1).partId(partIdSmaller).quantityOnHand(10).quantityReserved(0).build();
        PartInventory invLarger  = PartInventory.builder().inventoryId(2).partId(partIdLarger).quantityOnHand(10).quantityReserved(0).build();

        when(partReservationRepository.findByQuotationIdAndQuotationVersion(quotationId, 1)).thenReturn(java.util.Optional.empty());
        when(partReservationRepository.findByQuotationIdAndStatus(quotationId, com.mekong.parts.dto.PartReservationStatus.ACTIVE)).thenReturn(Collections.emptyList());
        when(partReservationRepository.findByJobCardIdAndStatus(jobCardId, com.mekong.parts.dto.PartReservationStatus.ACTIVE)).thenReturn(Collections.emptyList());

        when(partRepository.findByPartNumber("PART-A")).thenReturn(java.util.Optional.of(partLarger));
        when(partRepository.findByPartNumber("PART-B")).thenReturn(java.util.Optional.of(partSmaller));

        when(partInventoryRepository.findByPartIdForUpdate(partIdSmaller)).thenReturn(java.util.Optional.of(invSmaller));
        when(partInventoryRepository.findByPartIdForUpdate(partIdLarger)).thenReturn(java.util.Optional.of(invLarger));

        when(partReservationRepository.save(any(com.mekong.parts.entity.PartReservation.class)))
                .thenAnswer(inv -> inv.getArgument(0));

        // Client gửi PART-A trước, PART-B sau
        com.mekong.parts.dto.PartReservationRequestDTO request = com.mekong.parts.dto.PartReservationRequestDTO.builder()
                .quotationId(quotationId)
                .quotationVersion(1)
                .items(List.of(
                        new com.mekong.parts.dto.PartReservationItemRequestDTO("PART-A", 1),
                        new com.mekong.parts.dto.PartReservationItemRequestDTO("PART-B", 1)
                ))
                .build();

        outboundService.reserveJobCardParts(jobCardId, request);

        // Kiểm tra InOrder: findByPartIdForUpdate PHẢI được gọi theo thứ tự partIdSmaller TRƯỚC, partIdLarger SAU
        org.mockito.InOrder inOrder = org.mockito.Mockito.inOrder(partInventoryRepository);
        inOrder.verify(partInventoryRepository).findByPartIdForUpdate(partIdSmaller);
        inOrder.verify(partInventoryRepository).findByPartIdForUpdate(partIdLarger);
    }

    @Test
    @DisplayName("Reserve Job Card Parts: Idempotent Retry nhưng payload items khác -> ném lỗi xung đột payload")
    void testReserveJobCardParts_IdempotentRetry_PayloadMismatch_ThrowsConflict() {
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        UUID reservationId = UUID.randomUUID();

        com.mekong.parts.entity.PartReservation existing = com.mekong.parts.entity.PartReservation.builder()
                .reservationId(reservationId)
                .jobCardId(jobCardId)
                .quotationId(quotationId)
                .quotationVersion(1)
                .status(com.mekong.parts.dto.PartReservationStatus.ACTIVE)
                .build();

        com.mekong.parts.entity.PartReservationItem existingItem = com.mekong.parts.entity.PartReservationItem.builder()
                .partNumber("OIL-5W30")
                .quantityReserved(4)
                .build();

        when(partReservationRepository.findByQuotationIdAndQuotationVersion(quotationId, 1))
                .thenReturn(java.util.Optional.of(existing));
        when(partReservationItemRepository.findByReservationReservationId(reservationId))
                .thenReturn(List.of(existingItem));

        // Client retry nhưng gửi quantity = 6 (khác 4)
        com.mekong.parts.dto.PartReservationRequestDTO request = com.mekong.parts.dto.PartReservationRequestDTO.builder()
                .quotationId(quotationId)
                .quotationVersion(1)
                .items(List.of(new com.mekong.parts.dto.PartReservationItemRequestDTO("OIL-5W30", 6)))
                .build();

        assertThatThrownBy(() -> outboundService.reserveJobCardParts(jobCardId, request))
                .isInstanceOf(com.mekong.parts.common.exception.PartReservationConflictException.class)
                .hasMessageContaining("danh sách phụ tùng khác");
    }

    // ==========================================
    // TESTS CHO TASK V03C: RELEASE RESERVATION
    // ==========================================

    @Test
    @DisplayName("Release Reservation: Thành công giải phóng phụ tùng, giảm quantity_reserved, không đổi on-hand, chuyển trạng thái RELEASED")
    void testReleaseJobCardParts_Success() {
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        UUID reservationId = UUID.randomUUID();
        UUID partId = UUID.randomUUID();

        com.mekong.parts.entity.PartReservation reservation = com.mekong.parts.entity.PartReservation.builder()
                .reservationId(reservationId)
                .jobCardId(jobCardId)
                .quotationId(quotationId)
                .quotationVersion(1)
                .status(com.mekong.parts.dto.PartReservationStatus.ACTIVE)
                .build();

        com.mekong.parts.entity.PartReservationItem item = com.mekong.parts.entity.PartReservationItem.builder()
                .itemId(UUID.randomUUID())
                .reservation(reservation)
                .partId(partId)
                .partNumber("OIL-5W30")
                .quantityReserved(5)
                .quantityIssued(0)
                .build();

        PartInventory inv = PartInventory.builder()
                .partId(partId)
                .quantityOnHand(20)
                .quantityReserved(8) // Đang giữ 8 (trong đó có 5 của đơn này)
                .build();

        when(partReservationRepository.findByJobCardIdOrderByCreatedAtDesc(jobCardId))
                .thenReturn(List.of(reservation));
        when(partReservationItemRepository.findByReservationReservationId(reservationId))
                .thenReturn(List.of(item));
        when(partInventoryRepository.findByPartIdForUpdate(partId))
                .thenReturn(java.util.Optional.of(inv));
        when(partRepository.findById(partId))
                .thenReturn(java.util.Optional.of(Part.builder().partId(partId).partName("Nhớt").unit("LITRE").build()));
        when(partReservationRepository.save(any(com.mekong.parts.entity.PartReservation.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        com.mekong.parts.dto.PartReservationReleaseRequestDTO request = com.mekong.parts.dto.PartReservationReleaseRequestDTO.builder()
                .quotationId(quotationId)
                .quotationVersion(1)
                .reason("CUSTOMER_REJECTED")
                .notes("Khách từ chối sửa chữa")
                .build();

        com.mekong.parts.dto.PartReservationReleaseResponseDTO response = outboundService.releaseJobCardParts(jobCardId, request);

        assertThat(response).isNotNull();
        assertThat(response.getStatus()).isEqualTo(com.mekong.parts.dto.PartReservationStatus.RELEASED);
        assertThat(response.getTotalQuantityReleased()).isEqualTo(5);
        assertThat(response.getTotalItemsReleased()).isEqualTo(1);

        // Tồn kho: reserved giảm từ 8 xuống 3 (8 - 5), onHand giữ nguyên 20
        assertThat(inv.getQuantityReserved()).isEqualTo(3);
        assertThat(inv.getQuantityOnHand()).isEqualTo(20);

        verify(partInventoryRepository).save(inv);
        verify(partReservationRepository).save(reservation);
    }

    @Test
    @DisplayName("Release Reservation: Lý do hủy Job Card chuyển trạng thái sang CANCELLED")
    void testReleaseJobCardParts_JobCardCancelled_StatusCancelled() {
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        UUID reservationId = UUID.randomUUID();
        UUID partId = UUID.randomUUID();

        com.mekong.parts.entity.PartReservation reservation = com.mekong.parts.entity.PartReservation.builder()
                .reservationId(reservationId)
                .jobCardId(jobCardId)
                .quotationId(quotationId)
                .quotationVersion(1)
                .status(com.mekong.parts.dto.PartReservationStatus.ACTIVE)
                .build();

        com.mekong.parts.entity.PartReservationItem item = com.mekong.parts.entity.PartReservationItem.builder()
                .itemId(UUID.randomUUID())
                .reservation(reservation)
                .partId(partId)
                .partNumber("FILTER-01")
                .quantityReserved(2)
                .quantityIssued(0)
                .build();

        PartInventory inv = PartInventory.builder().partId(partId).quantityOnHand(10).quantityReserved(2).build();

        when(partReservationRepository.findByJobCardIdOrderByCreatedAtDesc(jobCardId)).thenReturn(List.of(reservation));
        when(partReservationItemRepository.findByReservationReservationId(reservationId)).thenReturn(List.of(item));
        when(partInventoryRepository.findByPartIdForUpdate(partId)).thenReturn(java.util.Optional.of(inv));
        when(partReservationRepository.save(any())).thenAnswer(invoc -> invoc.getArgument(0));

        com.mekong.parts.dto.PartReservationReleaseRequestDTO request = com.mekong.parts.dto.PartReservationReleaseRequestDTO.builder()
                .quotationId(quotationId)
                .reason("JOB_CARD_CANCELLED")
                .build();

        com.mekong.parts.dto.PartReservationReleaseResponseDTO response = outboundService.releaseJobCardParts(jobCardId, request);

        assertThat(response.getStatus()).isEqualTo(com.mekong.parts.dto.PartReservationStatus.CANCELLED);
        assertThat(inv.getQuantityReserved()).isZero();
    }

    @Test
    @DisplayName("Release Reservation: Xuất kho một phần -> Chỉ giải phóng lượng chưa xuất, không hoàn trả hàng đã xuất")
    void testReleaseJobCardParts_PartialIssue_ReleasesOnlyRemaining() {
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        UUID reservationId = UUID.randomUUID();
        UUID partId = UUID.randomUUID();

        com.mekong.parts.entity.PartReservation reservation = com.mekong.parts.entity.PartReservation.builder()
                .reservationId(reservationId)
                .jobCardId(jobCardId)
                .quotationId(quotationId)
                .quotationVersion(1)
                .status(com.mekong.parts.dto.PartReservationStatus.ACTIVE)
                .build();

        // Giữ 5 cái, nhưng đã xuất kho 2 cái -> Lượng còn giữ cần giải phóng chỉ là 3
        com.mekong.parts.entity.PartReservationItem item = com.mekong.parts.entity.PartReservationItem.builder()
                .itemId(UUID.randomUUID())
                .reservation(reservation)
                .partId(partId)
                .partNumber("OIL-5W30")
                .quantityReserved(5)
                .quantityIssued(2)
                .build();

        PartInventory inv = PartInventory.builder()
                .partId(partId)
                .quantityOnHand(18)   // 2 cái đã xuất vật lý trước đó nên onHand còn 18
                .quantityReserved(3)  // quantity_reserved trong kho hiện là 3
                .build();

        when(partReservationRepository.findByJobCardIdOrderByCreatedAtDesc(jobCardId)).thenReturn(List.of(reservation));
        when(partReservationItemRepository.findByReservationReservationId(reservationId)).thenReturn(List.of(item));
        when(partInventoryRepository.findByPartIdForUpdate(partId)).thenReturn(java.util.Optional.of(inv));
        when(partReservationRepository.save(any())).thenAnswer(invoc -> invoc.getArgument(0));

        com.mekong.parts.dto.PartReservationReleaseRequestDTO request = com.mekong.parts.dto.PartReservationReleaseRequestDTO.builder()
                .quotationId(quotationId)
                .build();

        com.mekong.parts.dto.PartReservationReleaseResponseDTO response = outboundService.releaseJobCardParts(jobCardId, request);

        // Số lượng được giải phóng chỉ là 3 (5 - 2)
        assertThat(response.getTotalQuantityReleased()).isEqualTo(3);
        assertThat(inv.getQuantityReserved()).isZero(); // 3 - 3 = 0
        assertThat(inv.getQuantityOnHand()).isEqualTo(18); // onHand không bị tăng lại
    }

    @Test
    @DisplayName("Release Reservation: Idempotency -> Gọi lại khi đã RELEASED thì không trừ kho lần thứ hai")
    void testReleaseJobCardParts_Idempotency_AlreadyReleased_NoDoubleDeduction() {
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        UUID reservationId = UUID.randomUUID();

        com.mekong.parts.entity.PartReservation alreadyReleased = com.mekong.parts.entity.PartReservation.builder()
                .reservationId(reservationId)
                .jobCardId(jobCardId)
                .quotationId(quotationId)
                .quotationVersion(1)
                .status(com.mekong.parts.dto.PartReservationStatus.RELEASED)
                .notes("Đã giải phóng trước đó")
                .build();

        when(partReservationRepository.findByJobCardIdOrderByCreatedAtDesc(jobCardId))
                .thenReturn(List.of(alreadyReleased));

        com.mekong.parts.dto.PartReservationReleaseRequestDTO request = com.mekong.parts.dto.PartReservationReleaseRequestDTO.builder()
                .quotationId(quotationId)
                .quotationVersion(1)
                .build();

        com.mekong.parts.dto.PartReservationReleaseResponseDTO response = outboundService.releaseJobCardParts(jobCardId, request);

        assertThat(response.getStatus()).isEqualTo(com.mekong.parts.dto.PartReservationStatus.RELEASED);
        assertThat(response.getTotalQuantityReleased()).isZero();

        // Xác nhận không bao giờ gọi khóa hay update part_inventory
        verifyNoInteractions(partInventoryRepository);
    }

    @Test
    @DisplayName("Release Reservation: Báo giá không khớp với Lệnh sửa chữa ném IllegalArgumentException")
    void testReleaseJobCardParts_WrongQuotationId_ThrowsBadRequest() {
        UUID jobCardId = UUID.randomUUID();
        UUID correctQuotationId = UUID.randomUUID();
        UUID wrongQuotationId = UUID.randomUUID();

        com.mekong.parts.entity.PartReservation reservation = com.mekong.parts.entity.PartReservation.builder()
                .jobCardId(jobCardId)
                .quotationId(correctQuotationId)
                .quotationVersion(1)
                .status(com.mekong.parts.dto.PartReservationStatus.ACTIVE)
                .build();

        when(partReservationRepository.findByJobCardIdOrderByCreatedAtDesc(jobCardId))
                .thenReturn(List.of(reservation));

        com.mekong.parts.dto.PartReservationReleaseRequestDTO request = com.mekong.parts.dto.PartReservationReleaseRequestDTO.builder()
                .quotationId(wrongQuotationId)
                .build();

        assertThatThrownBy(() -> outboundService.releaseJobCardParts(jobCardId, request))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("không khớp với thông tin giữ chỗ");
    }

    @Test
    @DisplayName("Release Reservation: Sai quotationVersion bị từ chối bằng 409 Conflict để tránh giải phóng nhầm phiên bản mới")
    void testReleaseJobCardParts_ConflictVersion_Throws409() {
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();

        com.mekong.parts.entity.PartReservation reservationV1 = com.mekong.parts.entity.PartReservation.builder()
                .jobCardId(jobCardId)
                .quotationId(quotationId)
                .quotationVersion(1)
                .status(com.mekong.parts.dto.PartReservationStatus.ACTIVE)
                .build();

        when(partReservationRepository.findByJobCardIdOrderByCreatedAtDesc(jobCardId))
                .thenReturn(List.of(reservationV1));

        // Request cũ gửi version 2 (trong khi hệ thống chỉ có version 1)
        com.mekong.parts.dto.PartReservationReleaseRequestDTO request = com.mekong.parts.dto.PartReservationReleaseRequestDTO.builder()
                .quotationId(quotationId)
                .quotationVersion(2)
                .build();

        assertThatThrownBy(() -> outboundService.releaseJobCardParts(jobCardId, request))
                .isInstanceOf(com.mekong.parts.common.exception.PartReservationConflictException.class)
                .hasMessageContaining("ở phiên bản 2");
    }

    @Test
    @DisplayName("Release Reservation: Không tìm thấy reservation ném ResourceNotFoundException (404)")
    void testReleaseJobCardParts_NotFound_Throws404() {
        UUID jobCardId = UUID.randomUUID();

        when(partReservationRepository.findByJobCardIdOrderByCreatedAtDesc(jobCardId))
                .thenReturn(Collections.emptyList());

        com.mekong.parts.dto.PartReservationReleaseRequestDTO request = com.mekong.parts.dto.PartReservationReleaseRequestDTO.builder()
                .quotationId(UUID.randomUUID())
                .build();

        assertThatThrownBy(() -> outboundService.releaseJobCardParts(jobCardId, request))
                .isInstanceOf(com.mekong.parts.common.exception.ResourceNotFoundException.class)
                .hasMessageContaining("Không tìm thấy thông tin giữ chỗ");
    }

    @Test
    @DisplayName("Release Reservation: Chống Deadlock bằng thứ tự khóa canonical (partId tăng dần)")
    void testReleaseJobCardParts_DeadlockPrevention_CanonicalPartIdLockOrder() {
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        UUID reservationId = UUID.randomUUID();

        UUID partIdSmaller = UUID.fromString("11111111-0000-0000-0000-000000000000");
        UUID partIdLarger  = UUID.fromString("22222222-0000-0000-0000-000000000000");

        com.mekong.parts.entity.PartReservation reservation = com.mekong.parts.entity.PartReservation.builder()
                .reservationId(reservationId)
                .jobCardId(jobCardId)
                .quotationId(quotationId)
                .quotationVersion(1)
                .status(com.mekong.parts.dto.PartReservationStatus.ACTIVE)
                .build();

        // Danh sách items trong DB có thể trả về theo thứ tự bất kỳ (ở đây giả sử itemLarger đứng trước)
        com.mekong.parts.entity.PartReservationItem itemLarger = com.mekong.parts.entity.PartReservationItem.builder()
                .partId(partIdLarger).partNumber("PART-A").quantityReserved(1).quantityIssued(0).build();
        com.mekong.parts.entity.PartReservationItem itemSmaller = com.mekong.parts.entity.PartReservationItem.builder()
                .partId(partIdSmaller).partNumber("PART-B").quantityReserved(1).quantityIssued(0).build();

        PartInventory invSmaller = PartInventory.builder().partId(partIdSmaller).quantityOnHand(10).quantityReserved(1).build();
        PartInventory invLarger  = PartInventory.builder().partId(partIdLarger).quantityOnHand(10).quantityReserved(1).build();

        when(partReservationRepository.findByJobCardIdOrderByCreatedAtDesc(jobCardId)).thenReturn(List.of(reservation));
        when(partReservationItemRepository.findByReservationReservationId(reservationId))
                .thenReturn(List.of(itemLarger, itemSmaller)); // Thứ tự ngẫu nhiên trong DB
        when(partInventoryRepository.findByPartIdForUpdate(partIdSmaller)).thenReturn(java.util.Optional.of(invSmaller));
        when(partInventoryRepository.findByPartIdForUpdate(partIdLarger)).thenReturn(java.util.Optional.of(invLarger));
        when(partReservationRepository.save(any())).thenAnswer(invoc -> invoc.getArgument(0));

        com.mekong.parts.dto.PartReservationReleaseRequestDTO request = com.mekong.parts.dto.PartReservationReleaseRequestDTO.builder()
                .quotationId(quotationId)
                .build();

        outboundService.releaseJobCardParts(jobCardId, request);

        // Kiểm tra InOrder: findByPartIdForUpdate PHẢI được gọi theo thứ tự partIdSmaller TRƯỚC, partIdLarger SAU
        org.mockito.InOrder inOrder = org.mockito.Mockito.inOrder(partInventoryRepository);
        inOrder.verify(partInventoryRepository).findByPartIdForUpdate(partIdSmaller);
        inOrder.verify(partInventoryRepository).findByPartIdForUpdate(partIdLarger);
    }

    @Test
    @DisplayName("Issue phụ tùng: Xuất toàn bộ thành công -> chuyển status reservation sang FULFILLED và trừ kho")
    void testIssueParts_Success_FullIssue_StatusBecomesFulfilled() {
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        UUID requestId = UUID.randomUUID();
        UUID reservationId = UUID.randomUUID();
        UUID partId = UUID.randomUUID();

        com.mekong.parts.entity.PartReservation reservation = com.mekong.parts.entity.PartReservation.builder()
                .reservationId(reservationId)
                .jobCardId(jobCardId)
                .quotationId(quotationId)
                .quotationVersion(1)
                .status(com.mekong.parts.dto.PartReservationStatus.ACTIVE)
                .build();

        com.mekong.parts.entity.PartReservationItem resItem = com.mekong.parts.entity.PartReservationItem.builder()
                .itemId(UUID.randomUUID())
                .reservation(reservation)
                .partId(partId)
                .partNumber("OIL-FIL-001")
                .quantityReserved(2)
                .quantityIssued(0)
                .build();

        PartInventory inventory = PartInventory.builder()
                .partId(partId)
                .quantityOnHand(10)
                .quantityReserved(2)
                .warehouseLocation("KHO-A1")
                .build();

        Part part = Part.builder()
                .partId(partId)
                .partNumber("OIL-FIL-001")
                .partName("Lọc nhớt")
                .unit("Cái")
                .retailPrice(new BigDecimal("150000.00"))
                .build();

        when(partOutboundIssueRepository.findByRequestId(requestId)).thenReturn(java.util.Optional.empty());
        when(partReservationRepository.findByJobCardIdOrderByCreatedAtDesc(jobCardId)).thenReturn(List.of(reservation));
        when(partReservationItemRepository.findByReservationReservationId(reservationId)).thenReturn(List.of(resItem));
        when(partInventoryRepository.findByPartIdForUpdate(partId)).thenReturn(java.util.Optional.of(inventory));
        when(partRepository.findById(partId)).thenReturn(java.util.Optional.of(part));
        when(partStockTransactionRepository.save(any())).thenAnswer(invoc -> {
            com.mekong.parts.entity.PartStockTransaction tx = invoc.getArgument(0);
            tx.setTransactionId(UUID.randomUUID());
            return tx;
        });
        when(partOutboundIssueRepository.save(any())).thenAnswer(invoc -> {
            com.mekong.parts.entity.PartOutboundIssue issue = invoc.getArgument(0);
            issue.setIssueId(UUID.randomUUID());
            return issue;
        });
        when(partReservationRepository.save(any())).thenAnswer(invoc -> invoc.getArgument(0));

        com.mekong.parts.dto.outbound.PartOutboundIssueRequestDTO request =
                com.mekong.parts.dto.outbound.PartOutboundIssueRequestDTO.builder()
                        .requestId(requestId)
                        .quotationId(quotationId)
                        .quotationVersion(1)
                        .items(List.of(
                                com.mekong.parts.dto.outbound.PartOutboundIssueItemRequestDTO.builder()
                                        .partNumber("OIL-FIL-001")
                                        .quantity(2)
                                        .build()
                        ))
                        .notes("Xuất kho bảo dưỡng")
                        .build();

        com.mekong.parts.dto.outbound.PartOutboundIssueResponseDTO response =
                outboundService.issueJobCardParts(jobCardId, request);

        assertThat(response).isNotNull();
        assertThat(response.getReservationStatus()).isEqualTo(com.mekong.parts.dto.PartReservationStatus.FULFILLED);
        assertThat(response.getTotalQuantityIssued()).isEqualTo(2);
        assertThat(inventory.getQuantityOnHand()).isEqualTo(8);
        assertThat(inventory.getQuantityReserved()).isEqualTo(0);
        assertThat(resItem.getQuantityIssued()).isEqualTo(2);

        verify(partStockTransactionRepository).save(any());
        verify(partOutboundIssueRepository).save(any());
    }

    @Test
    @DisplayName("Issue phụ tùng: Xuất một phần (Partial Issue) -> status reservation giữ nguyên ACTIVE")
    void testIssueParts_Success_PartialIssue_StatusRemainsActive() {
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        UUID requestId = UUID.randomUUID();
        UUID reservationId = UUID.randomUUID();
        UUID partId = UUID.randomUUID();

        com.mekong.parts.entity.PartReservation reservation = com.mekong.parts.entity.PartReservation.builder()
                .reservationId(reservationId)
                .jobCardId(jobCardId)
                .quotationId(quotationId)
                .quotationVersion(1)
                .status(com.mekong.parts.dto.PartReservationStatus.ACTIVE)
                .build();

        com.mekong.parts.entity.PartReservationItem resItem = com.mekong.parts.entity.PartReservationItem.builder()
                .itemId(UUID.randomUUID())
                .reservation(reservation)
                .partId(partId)
                .partNumber("SPARK-PLUG-001")
                .quantityReserved(4)
                .quantityIssued(0)
                .build();

        PartInventory inventory = PartInventory.builder()
                .partId(partId)
                .quantityOnHand(10)
                .quantityReserved(4)
                .build();

        Part part = Part.builder()
                .partId(partId)
                .partNumber("SPARK-PLUG-001")
                .partName("Bugi")
                .unit("Cái")
                .build();

        when(partOutboundIssueRepository.findByRequestId(requestId)).thenReturn(java.util.Optional.empty());
        when(partReservationRepository.findByJobCardIdOrderByCreatedAtDesc(jobCardId)).thenReturn(List.of(reservation));
        when(partReservationItemRepository.findByReservationReservationId(reservationId)).thenReturn(List.of(resItem));
        when(partInventoryRepository.findByPartIdForUpdate(partId)).thenReturn(java.util.Optional.of(inventory));
        when(partRepository.findById(partId)).thenReturn(java.util.Optional.of(part));
        when(partStockTransactionRepository.save(any())).thenAnswer(invoc -> {
            com.mekong.parts.entity.PartStockTransaction tx = invoc.getArgument(0);
            tx.setTransactionId(UUID.randomUUID());
            return tx;
        });
        when(partOutboundIssueRepository.save(any())).thenAnswer(invoc -> {
            com.mekong.parts.entity.PartOutboundIssue issue = invoc.getArgument(0);
            issue.setIssueId(UUID.randomUUID());
            return issue;
        });
        when(partReservationRepository.save(any())).thenAnswer(invoc -> invoc.getArgument(0));

        com.mekong.parts.dto.outbound.PartOutboundIssueRequestDTO request =
                com.mekong.parts.dto.outbound.PartOutboundIssueRequestDTO.builder()
                        .requestId(requestId)
                        .quotationId(quotationId)
                        .quotationVersion(1)
                        .items(List.of(
                                com.mekong.parts.dto.outbound.PartOutboundIssueItemRequestDTO.builder()
                                        .partNumber("SPARK-PLUG-001")
                                        .quantity(2)
                                        .build()
                        ))
                        .build();

        com.mekong.parts.dto.outbound.PartOutboundIssueResponseDTO response =
                outboundService.issueJobCardParts(jobCardId, request);

        assertThat(response).isNotNull();
        assertThat(response.getReservationStatus()).isEqualTo(com.mekong.parts.dto.PartReservationStatus.ACTIVE);
        assertThat(response.getTotalQuantityIssued()).isEqualTo(2);
        assertThat(inventory.getQuantityOnHand()).isEqualTo(8);
        assertThat(inventory.getQuantityReserved()).isEqualTo(2);
        assertThat(resItem.getQuantityIssued()).isEqualTo(2);
        assertThat(response.getItems().get(0).getQuantityRemaining()).isEqualTo(2);
    }

    @Test
    @DisplayName("Issue phụ tùng: Xuất vượt quá số lượng giữ chỗ còn lại -> ném PartReservationConflictException (409)")
    void testIssueParts_ExceedsRemainingReserved_ThrowsConflict() {
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        UUID requestId = UUID.randomUUID();
        UUID reservationId = UUID.randomUUID();
        UUID partId = UUID.randomUUID();

        com.mekong.parts.entity.PartReservation reservation = com.mekong.parts.entity.PartReservation.builder()
                .reservationId(reservationId)
                .jobCardId(jobCardId)
                .quotationId(quotationId)
                .quotationVersion(1)
                .status(com.mekong.parts.dto.PartReservationStatus.ACTIVE)
                .build();

        com.mekong.parts.entity.PartReservationItem resItem = com.mekong.parts.entity.PartReservationItem.builder()
                .itemId(UUID.randomUUID())
                .reservation(reservation)
                .partId(partId)
                .partNumber("OIL-FIL-001")
                .quantityReserved(2)
                .quantityIssued(1)
                .build();

        when(partOutboundIssueRepository.findByRequestId(requestId)).thenReturn(java.util.Optional.empty());
        when(partReservationRepository.findByJobCardIdOrderByCreatedAtDesc(jobCardId)).thenReturn(List.of(reservation));
        when(partReservationItemRepository.findByReservationReservationId(reservationId)).thenReturn(List.of(resItem));

        // Còn lại 1 nhưng yêu cầu xuất 2
        com.mekong.parts.dto.outbound.PartOutboundIssueRequestDTO request =
                com.mekong.parts.dto.outbound.PartOutboundIssueRequestDTO.builder()
                        .requestId(requestId)
                        .quotationId(quotationId)
                        .quotationVersion(1)
                        .items(List.of(
                                com.mekong.parts.dto.outbound.PartOutboundIssueItemRequestDTO.builder()
                                        .partNumber("OIL-FIL-001")
                                        .quantity(2)
                                        .build()
                        ))
                        .build();

        assertThatThrownBy(() -> outboundService.issueJobCardParts(jobCardId, request))
                .isInstanceOf(com.mekong.parts.common.exception.PartReservationConflictException.class)
                .hasMessageContaining("vượt quá số lượng giữ chỗ còn lại");
    }

    @Test
    @DisplayName("Issue phụ tùng: Idempotency Retry cùng requestId & cùng payload -> trả về kết quả cũ 200 OK")
    void testIssueParts_IdempotencyReplay_SameRequestId() {
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        UUID requestId = UUID.randomUUID();
        UUID issueId = UUID.randomUUID();
        UUID partId = UUID.randomUUID();

        com.mekong.parts.entity.PartReservation reservation = com.mekong.parts.entity.PartReservation.builder()
                .reservationId(UUID.randomUUID())
                .jobCardId(jobCardId)
                .quotationId(quotationId)
                .quotationVersion(1)
                .status(com.mekong.parts.dto.PartReservationStatus.FULFILLED)
                .build();

        com.mekong.parts.entity.PartOutboundIssue existingIssue = com.mekong.parts.entity.PartOutboundIssue.builder()
                .issueId(issueId)
                .requestId(requestId)
                .jobCardId(jobCardId)
                .quotationId(quotationId)
                .quotationVersion(1)
                .reservation(reservation)
                .totalQuantityIssued(2)
                .createdAt(LocalDateTime.now())
                .build();

        com.mekong.parts.entity.PartOutboundIssueItem issueItem = com.mekong.parts.entity.PartOutboundIssueItem.builder()
                .issueItemId(UUID.randomUUID())
                .issue(existingIssue)
                .partId(partId)
                .partNumber("OIL-FIL-001")
                .quantityIssued(2)
                .build();

        when(partOutboundIssueRepository.findByRequestId(requestId)).thenReturn(java.util.Optional.of(existingIssue));
        when(partOutboundIssueItemRepository.findByIssueIssueId(issueId)).thenReturn(List.of(issueItem));
        when(partReservationRepository.findById(reservation.getReservationId())).thenReturn(java.util.Optional.of(reservation));
        when(partRepository.findAllById(any())).thenReturn(Collections.emptyList());
        when(partInventoryRepository.findByPartIdIn(any())).thenReturn(Collections.emptyList());
        when(partReservationItemRepository.findByReservationReservationId(any())).thenReturn(Collections.emptyList());

        com.mekong.parts.dto.outbound.PartOutboundIssueRequestDTO request =
                com.mekong.parts.dto.outbound.PartOutboundIssueRequestDTO.builder()
                        .requestId(requestId)
                        .quotationId(quotationId)
                        .quotationVersion(1)
                        .items(List.of(
                                com.mekong.parts.dto.outbound.PartOutboundIssueItemRequestDTO.builder()
                                        .partNumber("OIL-FIL-001")
                                        .quantity(2)
                                        .build()
                        ))
                        .build();

        com.mekong.parts.dto.outbound.PartOutboundIssueResponseDTO response =
                outboundService.issueJobCardParts(jobCardId, request);

        assertThat(response).isNotNull();
        assertThat(response.getIssueId()).isEqualTo(issueId);
        assertThat(response.getTotalQuantityIssued()).isEqualTo(2);

        // Đảm bảo không ghi thêm transaction hay trừ kho lần hai
        verify(partStockTransactionRepository, org.mockito.Mockito.never()).save(any());
    }

    @Test
    @DisplayName("Issue phụ tùng: Idempotency Payload Mismatch (cùng requestId nhưng khác số lượng) -> ném 409 Conflict")
    void testIssueParts_IdempotencyMismatch_ThrowsConflict() {
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        UUID requestId = UUID.randomUUID();
        UUID issueId = UUID.randomUUID();
        UUID partId = UUID.randomUUID();

        com.mekong.parts.entity.PartReservation reservation = com.mekong.parts.entity.PartReservation.builder()
                .reservationId(UUID.randomUUID())
                .jobCardId(jobCardId)
                .quotationId(quotationId)
                .quotationVersion(1)
                .status(com.mekong.parts.dto.PartReservationStatus.ACTIVE)
                .build();

        com.mekong.parts.entity.PartOutboundIssue existingIssue = com.mekong.parts.entity.PartOutboundIssue.builder()
                .issueId(issueId)
                .requestId(requestId)
                .jobCardId(jobCardId)
                .quotationId(quotationId)
                .quotationVersion(1)
                .reservation(reservation)
                .totalQuantityIssued(2)
                .createdAt(LocalDateTime.now())
                .build();

        com.mekong.parts.entity.PartOutboundIssueItem issueItem = com.mekong.parts.entity.PartOutboundIssueItem.builder()
                .issueItemId(UUID.randomUUID())
                .issue(existingIssue)
                .partId(partId)
                .partNumber("OIL-FIL-001")
                .quantityIssued(2)
                .build();

        when(partOutboundIssueRepository.findByRequestId(requestId)).thenReturn(java.util.Optional.of(existingIssue));
        when(partOutboundIssueItemRepository.findByIssueIssueId(issueId)).thenReturn(List.of(issueItem));

        // Request mới cùng requestId nhưng gửi quantity = 3 (khác 2)
        com.mekong.parts.dto.outbound.PartOutboundIssueRequestDTO request =
                com.mekong.parts.dto.outbound.PartOutboundIssueRequestDTO.builder()
                        .requestId(requestId)
                        .quotationId(quotationId)
                        .quotationVersion(1)
                        .items(List.of(
                                com.mekong.parts.dto.outbound.PartOutboundIssueItemRequestDTO.builder()
                                        .partNumber("OIL-FIL-001")
                                        .quantity(3)
                                        .build()
                        ))
                        .build();

        assertThatThrownBy(() -> outboundService.issueJobCardParts(jobCardId, request))
                .isInstanceOf(com.mekong.parts.common.exception.PartReservationConflictException.class)
                .hasMessageContaining("Payload Mismatch");
    }

    @Test
    @DisplayName("Issue phụ tùng: Reservation đang ở trạng thái RELEASED -> ném 409 Conflict")
    void testIssueParts_NonActiveReservation_ThrowsConflict() {
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        UUID requestId = UUID.randomUUID();

        com.mekong.parts.entity.PartReservation reservation = com.mekong.parts.entity.PartReservation.builder()
                .reservationId(UUID.randomUUID())
                .jobCardId(jobCardId)
                .quotationId(quotationId)
                .quotationVersion(1)
                .status(com.mekong.parts.dto.PartReservationStatus.RELEASED)
                .build();

        when(partOutboundIssueRepository.findByRequestId(requestId)).thenReturn(java.util.Optional.empty());
        when(partReservationRepository.findByJobCardIdOrderByCreatedAtDesc(jobCardId)).thenReturn(List.of(reservation));

        com.mekong.parts.dto.outbound.PartOutboundIssueRequestDTO request =
                com.mekong.parts.dto.outbound.PartOutboundIssueRequestDTO.builder()
                        .requestId(requestId)
                        .quotationId(quotationId)
                        .quotationVersion(1)
                        .items(List.of(
                                com.mekong.parts.dto.outbound.PartOutboundIssueItemRequestDTO.builder()
                                        .partNumber("OIL-FIL-001")
                                        .quantity(1)
                                        .build()
                        ))
                        .build();

        assertThatThrownBy(() -> outboundService.issueJobCardParts(jobCardId, request))
                .isInstanceOf(com.mekong.parts.common.exception.PartReservationConflictException.class)
                .hasMessageContaining("chỉ cho phép xuất từ trạng thái ACTIVE");
    }

    @ParameterizedTest
    @CsvSource({
            "ACTIVE, 1, 0, RESERVED",
            "ACTIVE, 2, 1, PARTIALLY_ISSUED",
            "FULFILLED, 1, 1, ISSUED",
            "ACTIVE, 1, 1, ISSUED",
            "RELEASED, 2, 1, PARTIALLY_ISSUED",
            "RELEASED, 1, 0, RELEASED",
            "CANCELLED, 1, 0, RELEASED"
    })
    void readsOnlyExactReservation(PartReservationStatus state, int requested, int issued,
                                   ReservationPartResponse.Status expected) {
        UUID job = UUID.randomUUID(), quote = UUID.randomUUID(), part = UUID.randomUUID();
        var item = PartReservationItem.builder().itemId(UUID.randomUUID()).partId(part)
                .partNumber("PT-000001").quantityReserved(requested).quantityIssued(issued).build();
        var reservation = PartReservation.builder().jobCardId(job).quotationId(quote)
                .quotationVersion(2).status(state).items(List.of(item)).build();
        when(partReservationRepository.findByJobCardIdAndQuotationIdAndQuotationVersion(job, quote, 2))
                .thenReturn(Optional.of(reservation));
        when(partRepository.findAllById(List.of(part))).thenReturn(List.of());

        assertThat(outboundService.getReservationParts(job, quote, 2)).containsExactly(
                new ReservationPartResponse(item.getItemId(), job, quote, 2, part,
                        "PT-000001", null, requested, issued, expected));
        assertThat(outboundService.getReservationParts(job, quote, 1)).isEmpty();
        assertThat(outboundService.getReservationParts(job, UUID.randomUUID(), 2)).isEmpty();
        assertThat(outboundService.getReservationParts(UUID.randomUUID(), quote, 2)).isEmpty();
        verifyNoInteractions(jobCardPartRepository);
    }
}
