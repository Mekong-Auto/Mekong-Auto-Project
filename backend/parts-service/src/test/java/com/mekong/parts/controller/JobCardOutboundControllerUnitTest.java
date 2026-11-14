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
}
