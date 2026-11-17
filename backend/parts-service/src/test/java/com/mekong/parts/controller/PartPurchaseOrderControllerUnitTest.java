package com.mekong.parts.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.mekong.parts.common.exception.GlobalExceptionHandler;
import com.mekong.parts.common.exception.PartPurchaseOrderConflictException;
import com.mekong.parts.common.exception.ResourceNotFoundException;
import com.mekong.parts.dto.PartPurchaseOrderStatus;
import com.mekong.parts.dto.po.PartPurchaseOrderCreateRequestDTO;
import com.mekong.parts.dto.po.PartPurchaseOrderItemRequestDTO;
import com.mekong.parts.dto.po.PartPurchaseOrderItemResponseDTO;
import com.mekong.parts.dto.po.PartPurchaseOrderResponseDTO;
import com.mekong.parts.service.PartPurchaseOrderService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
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

import static org.hamcrest.Matchers.is;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
@DisplayName("Unit Test: REST Controller PartPurchaseOrderController (MockMvc Độc Lập)")
class PartPurchaseOrderControllerUnitTest {

    private MockMvc mockMvc;

    private ObjectMapper objectMapper;

    @Mock
    private PartPurchaseOrderService purchaseOrderService;

    @InjectMocks
    private PartPurchaseOrderController purchaseOrderController;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper();
        objectMapper.registerModule(new JavaTimeModule());

        mockMvc = MockMvcBuilders.standaloneSetup(purchaseOrderController)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    @DisplayName("POST /api/v1/parts/purchase-orders - Thành công 201 Created khi payload hợp lệ")
    void testCreatePurchaseOrder_Success() throws Exception {
        UUID requestId = UUID.randomUUID();
        UUID poId = UUID.randomUUID();
        UUID partId = UUID.randomUUID();

        PartPurchaseOrderCreateRequestDTO request = PartPurchaseOrderCreateRequestDTO.builder()
                .requestId(requestId)
                .expectedDeliveryDate(LocalDate.now().plusDays(14))
                .notes("Đơn đặt hàng định kỳ bổ sung kho đại lý")
                .items(List.of(
                        PartPurchaseOrderItemRequestDTO.builder()
                                .partNumber("PT-000001")
                                .quantity(20)
                                .build()
                ))
                .build();

        PartPurchaseOrderResponseDTO mockResponse = PartPurchaseOrderResponseDTO.builder()
                .poId(poId)
                .poNumber("PO-TEST-12345678901234567890")
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .expectedDeliveryDate(LocalDate.now().plusDays(14))
                .createdAt(LocalDateTime.now())
                .totalItems(1)
                .totalQuantityOrdered(20)
                .totalQuantityReceived(0)
                .items(List.of(
                        PartPurchaseOrderItemResponseDTO.builder()
                                .poItemId(1)
                                .partId(partId)
                                .partNumber("PT-000001")
                                .partName("Bộ má phanh Corolla Cross")
                                .quantityOrdered(20)
                                .quantityReceived(0)
                                .quantityPending(20)
                                .build()
                ))
                .build();

        when(purchaseOrderService.createPurchaseOrder(any(PartPurchaseOrderCreateRequestDTO.class)))
                .thenReturn(mockResponse);

        mockMvc.perform(post("/api/v1/parts/purchase-orders")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.message", is("Tạo đơn mua hàng OEM bổ sung kho thành công")))
                .andExpect(jsonPath("$.data.poId", is(poId.toString())))
                .andExpect(jsonPath("$.data.poNumber", is("PO-TEST-12345678901234567890")))
                .andExpect(jsonPath("$.data.orderStatus", is("ORDERED_FACTORY")))
                .andExpect(jsonPath("$.data.totalItems", is(1)))
                .andExpect(jsonPath("$.data.totalQuantityOrdered", is(20)))
                .andExpect(jsonPath("$.data.items[0].partNumber", is("PT-000001")));

        verify(purchaseOrderService).createPurchaseOrder(any(PartPurchaseOrderCreateRequestDTO.class));
    }

    @Test
    @DisplayName("POST /api/v1/parts/purchase-orders - Thất bại 400 Bad Request khi danh sách items rỗng")
    void testCreatePurchaseOrder_EmptyItems_Returns400() throws Exception {
        PartPurchaseOrderCreateRequestDTO request = PartPurchaseOrderCreateRequestDTO.builder()
                .notes("Đơn không có item")
                .items(Collections.emptyList())
                .build();

        mockMvc.perform(post("/api/v1/parts/purchase-orders")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)));
    }

    @Test
    @DisplayName("POST /api/v1/parts/purchase-orders - Thất bại 400 Bad Request khi partNumber rỗng hoặc quantity <= 0")
    void testCreatePurchaseOrder_InvalidItemFields_Returns400() throws Exception {
        PartPurchaseOrderCreateRequestDTO request = PartPurchaseOrderCreateRequestDTO.builder()
                .items(List.of(
                        PartPurchaseOrderItemRequestDTO.builder()
                                .partNumber("  ")
                                .quantity(0)
                                .build()
                ))
                .build();

        mockMvc.perform(post("/api/v1/parts/purchase-orders")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)));
    }

    @Test
    @DisplayName("POST /api/v1/parts/purchase-orders - Thất bại 404 Not Found khi mã phụ tùng không tồn tại")
    void testCreatePurchaseOrder_PartNotFound_Returns404() throws Exception {
        PartPurchaseOrderCreateRequestDTO request = PartPurchaseOrderCreateRequestDTO.builder()
                .items(List.of(
                        PartPurchaseOrderItemRequestDTO.builder()
                                .partNumber("PT-NON-EXISTING")
                                .quantity(10)
                                .build()
                ))
                .build();

        when(purchaseOrderService.createPurchaseOrder(any(PartPurchaseOrderCreateRequestDTO.class)))
                .thenThrow(new ResourceNotFoundException("Mã phụ tùng không tồn tại trong danh mục: PT-NON-EXISTING"));

        mockMvc.perform(post("/api/v1/parts/purchase-orders")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.message", is("Mã phụ tùng không tồn tại trong danh mục: PT-NON-EXISTING")));
    }

    @Test
    @DisplayName("POST /api/v1/parts/purchase-orders - Thất bại 409 Conflict khi idempotency payload mismatch")
    void testCreatePurchaseOrder_ConflictMismatch_Returns409() throws Exception {
        PartPurchaseOrderCreateRequestDTO request = PartPurchaseOrderCreateRequestDTO.builder()
                .requestId(UUID.randomUUID())
                .items(List.of(
                        PartPurchaseOrderItemRequestDTO.builder()
                                .partNumber("PT-000001")
                                .quantity(5)
                                .build()
                ))
                .build();

        when(purchaseOrderService.createPurchaseOrder(any(PartPurchaseOrderCreateRequestDTO.class)))
                .thenThrow(new PartPurchaseOrderConflictException("requestId đã tồn tại với thông tin đặt hàng khác (Payload Mismatch)."));

        mockMvc.perform(post("/api/v1/parts/purchase-orders")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.message", is("requestId đã tồn tại với thông tin đặt hàng khác (Payload Mismatch).")));
    }
}
