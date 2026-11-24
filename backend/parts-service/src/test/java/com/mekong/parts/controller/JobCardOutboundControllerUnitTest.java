package com.mekong.parts.controller;

import com.mekong.parts.common.exception.GlobalExceptionHandler;
import com.mekong.parts.dto.JobCardOutboundPreviewDTO;
import com.mekong.parts.dto.JobCardPartPreviewItemDTO;
import com.mekong.parts.dto.JobCardPartResponseDTO;
import com.mekong.parts.dto.JobCardPartStatus;
import com.mekong.parts.service.JobCardOutboundService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Collections;
import java.util.List;
import java.util.UUID;

import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
@DisplayName("JobCardOutboundController Unit Tests")
class JobCardOutboundControllerUnitTest {

    @Mock
    private JobCardOutboundService jobCardOutboundService;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        JobCardOutboundController controller = new JobCardOutboundController(jobCardOutboundService);
        mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    @DisplayName("GET /api/v1/parts/job-cards/{id}: Trả về 200 OK và danh sách phụ tùng")
    void testGetJobCardParts_Success() throws Exception {
        UUID jobCardId = UUID.randomUUID();
        JobCardPartResponseDTO item = JobCardPartResponseDTO.builder()
                .itemId(UUID.randomUUID())
                .jobCardId(jobCardId)
                .partId(UUID.randomUUID())
                .partNumber("PT-TEST-001")
                .partName("Lọc nhớt")
                .quantityRequested(2)
                .quantityIssued(0)
                .unitPrice(new BigDecimal("150000.00"))
                .totalAmount(new BigDecimal("300000.00"))
                .status(JobCardPartStatus.APPROVED)
                .build();

        when(jobCardOutboundService.getJobCardParts(eq(jobCardId))).thenReturn(List.of(item));

        mockMvc.perform(get("/api/v1/parts/job-cards/{jobCardId}", jobCardId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.message", is("Tra cứu danh sách phụ tùng của Lệnh sửa chữa thành công")))
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].partNumber", is("PT-TEST-001")))
                .andExpect(jsonPath("$.data[0].partName", is("Lọc nhớt")))
                .andExpect(jsonPath("$.data[0].status", is("APPROVED")));
    }

    @Test
    @DisplayName("GET /api/v1/parts/job-cards/{id}: Trả về 200 OK với danh sách rỗng khi chưa có phụ tùng")
    void testGetJobCardParts_EmptyList() throws Exception {
        UUID jobCardId = UUID.randomUUID();
        when(jobCardOutboundService.getJobCardParts(eq(jobCardId))).thenReturn(Collections.emptyList());

        mockMvc.perform(get("/api/v1/parts/job-cards/{jobCardId}", jobCardId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.message", is("Lệnh sửa chữa này hiện chưa có phụ tùng/vật tư nào được đăng ký")))
                .andExpect(jsonPath("$.data", hasSize(0)));
    }

    @Test
    @DisplayName("GET /api/v1/parts/job-cards/{id}/preview: Trả về 200 OK và đối tượng preview chi tiết")
    void testPreviewOutbound_Get_Success() throws Exception {
        UUID jobCardId = UUID.randomUUID();
        JobCardPartPreviewItemDTO previewItem = JobCardPartPreviewItemDTO.builder()
                .itemId(UUID.randomUUID())
                .jobCardId(jobCardId)
                .partId(UUID.randomUUID())
                .partNumber("PT-TEST-002")
                .partName("Bugi")
                .quantityRequested(4)
                .quantityIssued(0)
                .quantityRemaining(4)
                .quantityOnHand(10)
                .quantityAvailable(8)
                .status(JobCardPartStatus.APPROVED)
                .fulfillmentStatus("SUFFICIENT_STOCK")
                .shortageQuantity(0)
                .canFulfill(true)
                .message("Đủ tồn kho khả dụng để cấp phát")
                .build();

        JobCardOutboundPreviewDTO preview = JobCardOutboundPreviewDTO.builder()
                .jobCardId(jobCardId)
                .totalItems(1)
                .eligibleItemsCount(1)
                .sufficientItemsCount(1)
                .insufficientItemsCount(0)
                .completedItemsCount(0)
                .allSufficient(true)
                .canProceedToIssue(true)
                .items(List.of(previewItem))
                .previewAt(LocalDateTime.now())
                .note("Lưu ý: Kết quả xem trước phản ánh tồn kho tại thời điểm kiểm tra.")
                .build();

        when(jobCardOutboundService.previewOutbound(eq(jobCardId))).thenReturn(preview);

        mockMvc.perform(get("/api/v1/parts/job-cards/{jobCardId}/preview", jobCardId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.jobCardId", is(jobCardId.toString())))
                .andExpect(jsonPath("$.data.totalItems", is(1)))
                .andExpect(jsonPath("$.data.allSufficient", is(true)))
                .andExpect(jsonPath("$.data.canProceedToIssue", is(true)))
                .andExpect(jsonPath("$.data.items[0].partNumber", is("PT-TEST-002")))
                .andExpect(jsonPath("$.data.items[0].fulfillmentStatus", is("SUFFICIENT_STOCK")));
    }

    @Test
    @DisplayName("POST /api/v1/parts/job-cards/{id}/preview: Hỗ trợ gọi qua POST chuẩn REST trả về 200 OK")
    void testPreviewOutbound_Post_Success() throws Exception {
        UUID jobCardId = UUID.randomUUID();
        JobCardOutboundPreviewDTO preview = JobCardOutboundPreviewDTO.builder()
                .jobCardId(jobCardId)
                .totalItems(0)
                .items(Collections.emptyList())
                .allSufficient(true)
                .canProceedToIssue(false)
                .build();

        when(jobCardOutboundService.previewOutbound(eq(jobCardId))).thenReturn(preview);

        mockMvc.perform(post("/api/v1/parts/job-cards/{jobCardId}/preview", jobCardId)
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.totalItems", is(0)));
    }

    @Test
    @DisplayName("GET /api/v1/parts/job-cards/invalid-uuid: Trả về HTTP 400 Bad Request khi UUID không đúng định dạng")
    void testGetJobCardParts_InvalidUUID_Throws400() throws Exception {
        mockMvc.perform(get("/api/v1/parts/job-cards/not-a-valid-uuid"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)));
    }

    @Test
    @DisplayName("POST /api/v1/parts/job-cards/{id}/reserve: Giữ chỗ thành công trả về HTTP 201 Created")
    void testReserveParts_Success() throws Exception {
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        UUID reservationId = UUID.randomUUID();

        com.mekong.parts.dto.PartReservationResponseDTO responseDTO = com.mekong.parts.dto.PartReservationResponseDTO.builder()
                .reservationId(reservationId)
                .jobCardId(jobCardId)
                .quotationId(quotationId)
                .quotationVersion(1)
                .status(com.mekong.parts.dto.PartReservationStatus.ACTIVE)
                .totalItems(1)
                .totalQuantity(4)
                .reservedAt(LocalDateTime.now())
                .items(List.of(
                        com.mekong.parts.dto.PartReservationItemResponseDTO.builder()
                                .itemId(UUID.randomUUID())
                                .partId(UUID.randomUUID())
                                .partNumber("OIL-5W30")
                                .partName("Nhớt 5W30")
                                .quantityReserved(4)
                                .quantityOnHand(20)
                                .quantityReservedTotal(4)
                                .quantityAvailable(16)
                                .build()
                ))
                .build();

        when(jobCardOutboundService.reserveJobCardParts(eq(jobCardId), any(com.mekong.parts.dto.PartReservationRequestDTO.class)))
                .thenReturn(responseDTO);

        String json = """
                {
                  "quotationId": "%s",
                  "quotationVersion": 1,
                  "items": [
                    {
                      "partNumber": "OIL-5W30",
                      "quantity": 4
                    }
                  ],
                  "notes": "Giữ nhớt"
                }
                """.formatted(quotationId);

        mockMvc.perform(post("/api/v1/parts/job-cards/{jobCardId}/reserve", jobCardId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.reservationId", is(reservationId.toString())))
                .andExpect(jsonPath("$.data.totalQuantity", is(4)))
                .andExpect(jsonPath("$.data.status", is("ACTIVE")));
    }

    @Test
    @DisplayName("POST /api/v1/parts/job-cards/{id}/reserve: Thiếu hàng All-or-Nothing trả về HTTP 409 Conflict")
    void testReserveParts_ShortageConflict_Throws409() throws Exception {
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();

        com.mekong.parts.dto.PartReservationConflictResponseDTO conflictData = com.mekong.parts.dto.PartReservationConflictResponseDTO.builder()
                .jobCardId(jobCardId)
                .quotationId(quotationId)
                .quotationVersion(1)
                .conflictType("INSUFFICIENT_STOCK_ALL_OR_NOTHING")
                .shortages(List.of(
                        com.mekong.parts.dto.PartReservationShortageDTO.builder()
                                .partNumber("FILTER-01")
                                .partName("Lọc dầu")
                                .quantityRequested(5)
                                .quantityAvailable(2)
                                .shortageQuantity(3)
                                .reason("Tồn kho khả dụng không đủ (cần: 5, khả dụng: 2)")
                                .build()
                ))
                .build();

        when(jobCardOutboundService.reserveJobCardParts(eq(jobCardId), any(com.mekong.parts.dto.PartReservationRequestDTO.class)))
                .thenThrow(new com.mekong.parts.common.exception.PartReservationConflictException(
                        "Không đủ tồn kho khả dụng để giữ chỗ toàn bộ danh sách phụ tùng (All-or-Nothing)",
                        conflictData
                ));

        String json = """
                {
                  "quotationId": "%s",
                  "quotationVersion": 1,
                  "items": [
                    {
                      "partNumber": "FILTER-01",
                      "quantity": 5
                    }
                  ]
                }
                """.formatted(quotationId);

        mockMvc.perform(post("/api/v1/parts/job-cards/{jobCardId}/reserve", jobCardId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.data.conflictType", is("INSUFFICIENT_STOCK_ALL_OR_NOTHING")))
                .andExpect(jsonPath("$.data.shortages", hasSize(1)))
                .andExpect(jsonPath("$.data.shortages[0].partNumber", is("FILTER-01")))
                .andExpect(jsonPath("$.data.shortages[0].shortageQuantity", is(3)));
    }

    @Test
    @DisplayName("POST /api/v1/parts/job-cards/{id}/reserve: Dữ liệu không hợp lệ trả về HTTP 400 Bad Request")
    void testReserveParts_ValidationError_Throws400() throws Exception {
        UUID jobCardId = UUID.randomUUID();

        // quotationId null và items rỗng
        String json = """
                {
                  "quotationVersion": 1,
                  "items": []
                }
                """;

        mockMvc.perform(post("/api/v1/parts/job-cards/{jobCardId}/reserve", jobCardId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)));
    }

    @Test
    @DisplayName("POST /api/v1/parts/job-cards/{id}/release: Giải phóng thành công trả về HTTP 200 OK")
    void testReleaseParts_Success() throws Exception {
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        UUID reservationId = UUID.randomUUID();

        com.mekong.parts.dto.PartReservationReleaseResponseDTO responseDTO = com.mekong.parts.dto.PartReservationReleaseResponseDTO.builder()
                .reservationId(reservationId)
                .jobCardId(jobCardId)
                .quotationId(quotationId)
                .quotationVersion(1)
                .status(com.mekong.parts.dto.PartReservationStatus.RELEASED)
                .reason("CUSTOMER_REJECTED")
                .releasedAt(LocalDateTime.now())
                .totalItemsReleased(1)
                .totalQuantityReleased(4)
                .build();

        when(jobCardOutboundService.releaseJobCardParts(eq(jobCardId), any(com.mekong.parts.dto.PartReservationReleaseRequestDTO.class)))
                .thenReturn(responseDTO);

        String json = """
                {
                  "quotationId": "%s",
                  "quotationVersion": 1,
                  "reason": "CUSTOMER_REJECTED"
                }
                """.formatted(quotationId);

        mockMvc.perform(post("/api/v1/parts/job-cards/{jobCardId}/release", jobCardId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.reservationId", is(reservationId.toString())))
                .andExpect(jsonPath("$.data.status", is("RELEASED")))
                .andExpect(jsonPath("$.data.totalQuantityReleased", is(4)));
    }

    @Test
    @DisplayName("POST /api/v1/parts/job-cards/{id}/release: Thiếu quotationId trả về HTTP 400 Bad Request")
    void testReleaseParts_QuotationIdNull_Throws400() throws Exception {
        UUID jobCardId = UUID.randomUUID();
        String json = """
                {
                  "reason": "CUSTOMER_REJECTED"
                }
                """;

        mockMvc.perform(post("/api/v1/parts/job-cards/{jobCardId}/release", jobCardId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)));
    }

    @Test
    @DisplayName("POST /api/v1/parts/job-cards/{id}/release: Không tìm thấy reservation trả về HTTP 404 Not Found")
    void testReleaseParts_NotFound_Throws404() throws Exception {
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();

        when(jobCardOutboundService.releaseJobCardParts(eq(jobCardId), any(com.mekong.parts.dto.PartReservationReleaseRequestDTO.class)))
                .thenThrow(new com.mekong.parts.common.exception.ResourceNotFoundException("Không tìm thấy thông tin giữ chỗ"));

        String json = """
                {
                  "quotationId": "%s"
                }
                """.formatted(quotationId);

        mockMvc.perform(post("/api/v1/parts/job-cards/{jobCardId}/release", jobCardId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success", is(false)));
    }

    @Test
    @DisplayName("POST /api/v1/parts/job-cards/{id}/release: Sai quotationVersion trả về HTTP 409 Conflict")
    void testReleaseParts_ConflictVersion_Throws409() throws Exception {
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();

        when(jobCardOutboundService.releaseJobCardParts(eq(jobCardId), any(com.mekong.parts.dto.PartReservationReleaseRequestDTO.class)))
                .thenThrow(new com.mekong.parts.common.exception.PartReservationConflictException("Phiên bản báo giá không khớp"));

        String json = """
                {
                  "quotationId": "%s",
                  "quotationVersion": 2
                }
                """.formatted(quotationId);

        mockMvc.perform(post("/api/v1/parts/job-cards/{jobCardId}/release", jobCardId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success", is(false)));
    }

    @Test
    @DisplayName("POST /api/v1/parts/job-cards/{id}/issue: Xuất kho thành công trả về HTTP 200 OK")
    void testIssueParts_Success() throws Exception {
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        UUID requestId = UUID.randomUUID();
        UUID issueId = UUID.randomUUID();

        com.mekong.parts.dto.outbound.PartOutboundIssueResponseDTO response =
                com.mekong.parts.dto.outbound.PartOutboundIssueResponseDTO.builder()
                        .issueId(issueId)
                        .requestId(requestId)
                        .jobCardId(jobCardId)
                        .quotationId(quotationId)
                        .quotationVersion(1)
                        .reservationStatus(com.mekong.parts.dto.PartReservationStatus.ACTIVE)
                        .totalItems(1)
                        .totalQuantityIssued(2)
                        .issuedAt(LocalDateTime.now())
                        .items(List.of(
                                com.mekong.parts.dto.outbound.PartOutboundIssueItemResponseDTO.builder()
                                        .partNumber("OIL-FIL-001")
                                        .partName("Lọc nhớt")
                                        .unit("Cái")
                                        .quantityIssuedThisTime(2)
                                        .quantityReserved(2)
                                        .totalQuantityIssued(2)
                                        .quantityRemaining(0)
                                        .quantityOnHandAfter(8)
                                        .quantityReservedAfter(0)
                                        .quantityAvailableAfter(8)
                                        .build()
                        ))
                        .build();

        when(jobCardOutboundService.issueJobCardParts(eq(jobCardId), any(com.mekong.parts.dto.outbound.PartOutboundIssueRequestDTO.class)))
                .thenReturn(response);

        String json = """
                {
                  "requestId": "%s",
                  "quotationId": "%s",
                  "quotationVersion": 1,
                  "items": [
                    {
                      "partNumber": "OIL-FIL-001",
                      "quantity": 2
                    }
                  ]
                }
                """.formatted(requestId, quotationId);

        mockMvc.perform(post("/api/v1/parts/job-cards/{jobCardId}/issue", jobCardId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.message", is("Xuất kho phụ tùng cho Lệnh sửa chữa thành công")))
                .andExpect(jsonPath("$.data.issueId", is(issueId.toString())))
                .andExpect(jsonPath("$.data.totalQuantityIssued", is(2)))
                .andExpect(jsonPath("$.data.items[0].partNumber", is("OIL-FIL-001")));
    }

    @Test
    @DisplayName("POST /api/v1/parts/job-cards/{id}/issue: Thiếu requestId trả về HTTP 400 Bad Request")
    void testIssueParts_MissingRequestId_Throws400() throws Exception {
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();

        String json = """
                {
                  "quotationId": "%s",
                  "quotationVersion": 1,
                  "items": [
                    {
                      "partNumber": "OIL-FIL-001",
                      "quantity": 2
                    }
                  ]
                }
                """.formatted(quotationId);

        mockMvc.perform(post("/api/v1/parts/job-cards/{jobCardId}/issue", jobCardId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)));
    }

    @Test
    @DisplayName("POST /api/v1/parts/job-cards/{id}/issue: Xung đột hoặc quá lượng trả về HTTP 409 Conflict")
    void testIssueParts_Conflict_Throws409() throws Exception {
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        UUID requestId = UUID.randomUUID();

        when(jobCardOutboundService.issueJobCardParts(eq(jobCardId), any(com.mekong.parts.dto.outbound.PartOutboundIssueRequestDTO.class)))
                .thenThrow(new com.mekong.parts.common.exception.PartReservationConflictException("Số lượng xuất vượt quá lượng giữ"));

        String json = """
                {
                  "requestId": "%s",
                  "quotationId": "%s",
                  "quotationVersion": 1,
                  "items": [
                    {
                      "partNumber": "OIL-FIL-001",
                      "quantity": 99
                    }
                  ]
                }
                """.formatted(requestId, quotationId);

        mockMvc.perform(post("/api/v1/parts/job-cards/{jobCardId}/issue", jobCardId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success", is(false)));
    }
}
