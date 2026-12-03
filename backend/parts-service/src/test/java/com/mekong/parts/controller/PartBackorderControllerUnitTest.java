package com.mekong.parts.controller;

import com.mekong.parts.common.exception.GlobalExceptionHandler;
import com.mekong.parts.common.exception.PartBackorderConflictException;
import com.mekong.parts.common.exception.ResourceNotFoundException;
import com.mekong.parts.dto.PartPurchaseOrderStatus;
import com.mekong.parts.dto.backorder.PartBackorderCancelRequestDTO;
import com.mekong.parts.dto.backorder.PartBackorderCreateRequestDTO;
import com.mekong.parts.dto.backorder.PartBackorderItemRequestDTO;
import com.mekong.parts.dto.backorder.PartBackorderItemResponseDTO;
import com.mekong.parts.dto.backorder.PartBackorderResponseDTO;
import com.mekong.parts.service.PartBackorderService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.time.LocalDate;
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
@DisplayName("PartBackorderController Unit Tests")
class PartBackorderControllerUnitTest {

    @Mock
    private PartBackorderService backorderService;

    private MockMvc mockMvc;

    private final UUID sampleJobCardId = UUID.fromString("64191316-db72-4b2a-bf31-08103cba7c01");
    private final UUID samplePoId = UUID.fromString("e0000000-0000-0000-0000-000000000001");

    @BeforeEach
    void setUp() {
        PartBackorderController controller = new PartBackorderController(backorderService);
        mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    @DisplayName("POST /job-cards/{id}/backorders - Thành công trả về 201 Created")
    void createJobCardBackorder_Success() throws Exception {
        PartBackorderResponseDTO responseDTO = PartBackorderResponseDTO.builder()
                .poId(samplePoId)
                .poNumber("BO-20261117-001")
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .expectedDeliveryDate(LocalDate.now().plusDays(5))
                .targetJobCardId(sampleJobCardId)
                .totalItems(1)
                .totalQuantityOrdered(3)
                .totalQuantityReceived(0)
                .createdAt(LocalDateTime.now())
                .items(List.of(
                        PartBackorderItemResponseDTO.builder()
                                .poItemId(101)
                                .partId(UUID.randomUUID())
                                .partNumber("PT-000001")
                                .partName("Má phanh Corolla Cross")
                                .quantityOrdered(3)
                                .quantityReceived(0)
                                .quantityPending(3)
                                .targetJobCardId(sampleJobCardId)
                                .build()
                ))
                .build();

        when(backorderService.createJobCardBackorder(eq(sampleJobCardId), any(PartBackorderCreateRequestDTO.class)))
                .thenReturn(responseDTO);

        String jsonPayload = """
                {
                    "items": [
                        {
                            "partNumber": "PT-000001",
                            "quantity": 3
                        }
                    ],
                    "requestId": "a0000000-0000-0000-0000-000000000001",
                    "notes": "Đặt bù gấp cho khách bảo dưỡng"
                }
                """;

        mockMvc.perform(post("/api/v1/parts/job-cards/{jobCardId}/backorders", sampleJobCardId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(jsonPayload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.poNumber", is("BO-20261117-001")))
                .andExpect(jsonPath("$.data.orderStatus", is("ORDERED_FACTORY")))
                .andExpect(jsonPath("$.data.totalQuantityOrdered", is(3)))
                .andExpect(jsonPath("$.data.items", hasSize(1)))
                .andExpect(jsonPath("$.data.items[0].partNumber", is("PT-000001")));
    }

    @Test
    @DisplayName("POST /job-cards/{id}/backorders - Lỗi 400 khi danh sách items rỗng")
    void createJobCardBackorder_EmptyItems_Returns400() throws Exception {
        String jsonPayload = """
                {
                    "items": []
                }
                """;

        mockMvc.perform(post("/api/v1/parts/job-cards/{jobCardId}/backorders", sampleJobCardId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(jsonPayload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)));
    }

    @Test
    @DisplayName("POST /job-cards/{id}/backorders - Lỗi 400 khi số lượng <= 0")
    void createJobCardBackorder_InvalidQuantity_Returns400() throws Exception {
        String jsonPayload = """
                {
                    "items": [
                        {
                            "partNumber": "PT-000001",
                            "quantity": 0
                        }
                    ]
                }
                """;

        mockMvc.perform(post("/api/v1/parts/job-cards/{jobCardId}/backorders", sampleJobCardId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(jsonPayload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)));
    }

    @Test
    @DisplayName("POST /job-cards/{id}/backorders - Lỗi 400 khi partNumber để trống")
    void createJobCardBackorder_BlankPartNumber_Returns400() throws Exception {
        String jsonPayload = """
                {
                    "items": [
                        {
                            "partNumber": "   ",
                            "quantity": 2
                        }
                    ]
                }
                """;

        mockMvc.perform(post("/api/v1/parts/job-cards/{jobCardId}/backorders", sampleJobCardId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(jsonPayload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)));
    }

    @Test
    @DisplayName("GET /job-cards/{id}/backorders - Thành công trả về 200 OK")
    void getJobCardBackorders_Success() throws Exception {
        PartBackorderResponseDTO bo = PartBackorderResponseDTO.builder()
                .poId(samplePoId)
                .poNumber("BO-20261117-001")
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .targetJobCardId(sampleJobCardId)
                .totalItems(1)
                .totalQuantityOrdered(2)
                .build();

        when(backorderService.getJobCardBackorders(sampleJobCardId)).thenReturn(List.of(bo));

        mockMvc.perform(get("/api/v1/parts/job-cards/{jobCardId}/backorders", sampleJobCardId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].poNumber", is("BO-20261117-001")));
    }

    @Test
    @DisplayName("GET /job-cards/{id}/backorders - Trả về 200 OK với danh sách rỗng")
    void getJobCardBackorders_Empty_Returns200() throws Exception {
        when(backorderService.getJobCardBackorders(sampleJobCardId)).thenReturn(Collections.emptyList());

        mockMvc.perform(get("/api/v1/parts/job-cards/{jobCardId}/backorders", sampleJobCardId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data", hasSize(0)));
    }

    @Test
    @DisplayName("GET /backorders - Lọc theo trạng thái thành công")
    void getAllBackorders_WithFilter_Success() throws Exception {
        PartBackorderResponseDTO bo = PartBackorderResponseDTO.builder()
                .poId(samplePoId)
                .poNumber("BO-20261117-002")
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .totalItems(2)
                .build();

        when(backorderService.getAllBackorders(PartPurchaseOrderStatus.ORDERED_FACTORY)).thenReturn(List.of(bo));

        mockMvc.perform(get("/api/v1/parts/backorders")
                        .param("status", "ORDERED_FACTORY"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].orderStatus", is("ORDERED_FACTORY")));
    }

    @Test
    @DisplayName("GET /backorders/{poId} - Thành công trả về chi tiết đơn")
    void getBackorderById_Success() throws Exception {
        PartBackorderResponseDTO bo = PartBackorderResponseDTO.builder()
                .poId(samplePoId)
                .poNumber("BO-20261117-003")
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .build();

        when(backorderService.getBackorderById(samplePoId)).thenReturn(bo);

        mockMvc.perform(get("/api/v1/parts/backorders/{poId}", samplePoId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.poId", is(samplePoId.toString())));
    }

    @Test
    @DisplayName("GET /backorders/{poId} - Lỗi 404 khi không tìm thấy đơn")
    void getBackorderById_NotFound() throws Exception {
        when(backorderService.getBackorderById(samplePoId))
                .thenThrow(new ResourceNotFoundException("Không tìm thấy đơn đặt hàng"));

        mockMvc.perform(get("/api/v1/parts/backorders/{poId}", samplePoId))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success", is(false)));
    }

    @Test
    @DisplayName("POST /job-cards/{id}/backorders - Lỗi 409 khi requestId bị xung đột payload hoặc JobCard")
    void createJobCardBackorder_Conflict_Returns409() throws Exception {
        when(backorderService.createJobCardBackorder(eq(sampleJobCardId), any(PartBackorderCreateRequestDTO.class)))
                .thenThrow(new com.mekong.parts.common.exception.PartBackorderConflictException(
                        "requestId đã tồn tại với thông tin Lệnh sửa chữa khác (Payload Mismatch)"));

        String jsonPayload = """
                {
                    "items": [
                        {
                            "partNumber": "PT-000001",
                            "quantity": 2
                        }
                    ],
                    "requestId": "a0000000-0000-0000-0000-000000000001"
                }
                """;

        mockMvc.perform(post("/api/v1/parts/job-cards/{jobCardId}/backorders", sampleJobCardId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(jsonPayload))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("Payload Mismatch")));
    }

    @Test
    @DisplayName("POST /backorders/{poId}/receive - Nhận hàng thành công trả về 200 OK")
    void receiveBackorder_Success() throws Exception {
        com.mekong.parts.dto.backorder.PartBackorderReceiveResponseDTO responseDTO =
                com.mekong.parts.dto.backorder.PartBackorderReceiveResponseDTO.builder()
                        .poId(samplePoId)
                        .poNumber("BO-20261117-001")
                        .orderStatus(PartPurchaseOrderStatus.RECEIVED)
                        .fullyReceived(true)
                        .totalQuantityReceivedThisTime(3)
                        .receivedAt(LocalDateTime.now())
                        .items(List.of(
                                com.mekong.parts.dto.backorder.PartBackorderReceiveItemResponseDTO.builder()
                                        .poItemId(101)
                                        .partId(UUID.randomUUID())
                                        .partNumber("PT-000001")
                                        .partName("Má phanh Corolla Cross")
                                        .quantityReceivedThisTime(3)
                                        .totalQuantityReceived(3)
                                        .quantityOrdered(3)
                                        .remainingQuantity(0)
                                        .previousQuantityOnHand(5)
                                        .newQuantityOnHand(8)
                                        .quantityAvailable(6)
                                        .previousUnitCost(java.math.BigDecimal.valueOf(100000))
                                        .newUnitCost(java.math.BigDecimal.valueOf(110000))
                                        .build()
                        ))
                        .build();

        when(backorderService.receiveBackorder(eq(samplePoId), any(com.mekong.parts.dto.backorder.PartBackorderReceiveRequestDTO.class)))
                .thenReturn(responseDTO);

        String jsonPayload = """
                {
                    "requestId": "b0000000-0000-0000-0000-000000000001",
                    "referenceNumber": "GRN-2026-001",
                    "notes": "Nhận đủ đợt 1",
                    "items": [
                        {
                            "partNumber": "PT-000001",
                            "quantity": 3,
                            "unitCost": 120000.00
                        }
                    ]
                }
                """;

        mockMvc.perform(post("/api/v1/parts/backorders/{poId}/receive", samplePoId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(jsonPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.poId", is(samplePoId.toString())))
                .andExpect(jsonPath("$.data.orderStatus", is("RECEIVED")))
                .andExpect(jsonPath("$.data.fullyReceived", is(true)))
                .andExpect(jsonPath("$.data.totalQuantityReceivedThisTime", is(3)))
                .andExpect(jsonPath("$.data.items", hasSize(1)));
    }

    @Test
    @DisplayName("POST /backorders/{poId}/receive - Lỗi 400 khi danh sách items rỗng")
    void receiveBackorder_EmptyItems_Returns400() throws Exception {
        String jsonPayload = """
                {
                    "requestId": "b0000000-0000-0000-0000-000000000001",
                    "items": []
                }
                """;

        mockMvc.perform(post("/api/v1/parts/backorders/{poId}/receive", samplePoId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(jsonPayload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)));
    }

    @Test
    @DisplayName("POST /backorders/{poId}/receive - Lỗi 409 khi requestId bị xung đột payload")
    void receiveBackorder_Conflict_Returns409() throws Exception {
        when(backorderService.receiveBackorder(eq(samplePoId), any(com.mekong.parts.dto.backorder.PartBackorderReceiveRequestDTO.class)))
                .thenThrow(new com.mekong.parts.common.exception.PartBackorderConflictException(
                        "requestId đã tồn tại với thông tin nhận hàng khác (Payload Mismatch)"));

        String jsonPayload = """
                {
                    "requestId": "b0000000-0000-0000-0000-000000000001",
                    "items": [
                        {
                            "partNumber": "PT-000001",
                            "quantity": 2,
                            "unitCost": 120000.00
                        }
                    ]
                }
                """;

        mockMvc.perform(post("/api/v1/parts/backorders/{poId}/receive", samplePoId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(jsonPayload))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("Payload Mismatch")));
    }

    @Test
    @DisplayName("POST /backorders/{poId}/receive - Lỗi 400 khi PO đang ở trạng thái DRAFT")
    void receiveBackorder_DraftPO_Returns400() throws Exception {
        when(backorderService.receiveBackorder(eq(samplePoId), any(com.mekong.parts.dto.backorder.PartBackorderReceiveRequestDTO.class)))
                .thenThrow(new IllegalStateException("Không thể nhận hàng cho đơn đặt hàng đang ở trạng thái DRAFT"));

        String jsonPayload = """
                {
                    "items": [
                        {
                            "partNumber": "PT-000001",
                            "quantity": 2,
                            "unitCost": 120000.00
                        }
                    ]
                }
                """;

        mockMvc.perform(post("/api/v1/parts/backorders/{poId}/receive", samplePoId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(jsonPayload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("DRAFT")));
    }

    @Test
    @DisplayName("POST /backorders/{poId}/cancel - Hủy thành công trả về 200 OK")
    void cancelBackorder_Success() throws Exception {
        PartBackorderResponseDTO responseDTO = PartBackorderResponseDTO.builder()
                .poId(samplePoId)
                .poNumber("BO-20261203-001")
                .orderStatus(PartPurchaseOrderStatus.CANCELLED)
                .targetJobCardId(sampleJobCardId)
                .cancelReason("Khách hủy lệnh")
                .cancelledAt(LocalDateTime.now())
                .build();

        when(backorderService.cancelBackorder(eq(samplePoId), any(PartBackorderCancelRequestDTO.class)))
                .thenReturn(responseDTO);

        mockMvc.perform(post("/api/v1/parts/backorders/{poId}/cancel", samplePoId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"cancelReason\":\"Khách hủy lệnh\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.orderStatus", is("CANCELLED")))
                .andExpect(jsonPath("$.data.cancelReason", is("Khách hủy lệnh")));
    }

    @Test
    @DisplayName("POST /backorders/{poId}/cancel - Trả về 409 Conflict khi đơn đang IN_TRANSIT")
    void cancelBackorder_InTransit_Returns409() throws Exception {
        when(backorderService.cancelBackorder(eq(samplePoId), any()))
                .thenThrow(new PartBackorderConflictException("Không thể hủy đơn Backorder đang ở trạng thái IN_TRANSIT"));

        mockMvc.perform(post("/api/v1/parts/backorders/{poId}/cancel", samplePoId))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("IN_TRANSIT")));
    }
}
