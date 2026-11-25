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
import com.mekong.parts.dto.po.PartPurchaseOrderReceiveItemRequestDTO;
import com.mekong.parts.dto.po.PartPurchaseOrderReceiveItemResponseDTO;
import com.mekong.parts.dto.po.PartPurchaseOrderReceiveRequestDTO;
import com.mekong.parts.dto.po.PartPurchaseOrderReceiveResponseDTO;
import com.mekong.parts.dto.po.PartPurchaseOrderResponseDTO;
import com.mekong.parts.service.PartPurchaseOrderService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.math.BigDecimal;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Collections;
import java.util.List;
import java.util.UUID;

import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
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
                .setCustomArgumentResolvers(new org.springframework.data.web.PageableHandlerMethodArgumentResolver())
                .setConversionService(new org.springframework.format.support.DefaultFormattingConversionService())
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

    @Test
    @DisplayName("GET /api/v1/parts/purchase-orders - Thành công 200 OK với phân trang và bộ lọc")
    void testGetPurchaseOrders_WithFiltersAndPagination_Success() throws Exception {
        UUID poId = UUID.randomUUID();
        PartPurchaseOrderResponseDTO item = PartPurchaseOrderResponseDTO.builder()
                .poId(poId)
                .poNumber("PO-TEST-11111111111111111111")
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .totalItems(1)
                .totalQuantityOrdered(15)
                .totalQuantityReceived(0)
                .createdAt(LocalDateTime.now())
                .items(Collections.emptyList())
                .build();

        Page<PartPurchaseOrderResponseDTO> pageResult = new PageImpl<>(List.of(item), PageRequest.of(0, 10), 1);

        when(purchaseOrderService.getPurchaseOrders(eq(PartPurchaseOrderStatus.ORDERED_FACTORY),
                eq(LocalDate.of(2026, 11, 1)), eq(LocalDate.of(2026, 11, 30)), any(Pageable.class)))
                .thenReturn(pageResult);

        mockMvc.perform(get("/api/v1/parts/purchase-orders")
                        .param("status", "ORDERED_FACTORY")
                        .param("fromDate", "2026-11-01")
                        .param("toDate", "2026-11-30")
                        .param("page", "0")
                        .param("size", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.message", is("Tra cứu danh sách đơn mua hàng OEM thành công")))
                .andExpect(jsonPath("$.data.content", hasSize(1)))
                .andExpect(jsonPath("$.data.content[0].poId", is(poId.toString())))
                .andExpect(jsonPath("$.data.content[0].poNumber", is("PO-TEST-11111111111111111111")))
                .andExpect(jsonPath("$.data.content[0].orderStatus", is("ORDERED_FACTORY")))
                .andExpect(jsonPath("$.data.totalElements", is(1)));

        verify(purchaseOrderService).getPurchaseOrders(eq(PartPurchaseOrderStatus.ORDERED_FACTORY),
                eq(LocalDate.of(2026, 11, 1)), eq(LocalDate.of(2026, 11, 30)), any(Pageable.class));
    }

    @Test
    @DisplayName("GET /api/v1/parts/purchase-orders/{poId} - Thành công 200 OK trả về chi tiết đơn mua hàng")
    void testGetPurchaseOrderById_Success() throws Exception {
        UUID poId = UUID.randomUUID();
        UUID partId = UUID.randomUUID();

        PartPurchaseOrderResponseDTO mockResponse = PartPurchaseOrderResponseDTO.builder()
                .poId(poId)
                .poNumber("PO-DETAIL-99999999999999999999")
                .orderStatus(PartPurchaseOrderStatus.ORDERED_FACTORY)
                .totalItems(1)
                .totalQuantityOrdered(10)
                .totalQuantityReceived(4)
                .createdAt(LocalDateTime.now())
                .items(List.of(
                        PartPurchaseOrderItemResponseDTO.builder()
                                .poItemId(1)
                                .partId(partId)
                                .partNumber("PT-000002")
                                .partName("Lọc dầu động cơ")
                                .quantityOrdered(10)
                                .quantityReceived(4)
                                .quantityPending(6)
                                .build()
                ))
                .build();

        when(purchaseOrderService.getPurchaseOrderById(poId)).thenReturn(mockResponse);

        mockMvc.perform(get("/api/v1/parts/purchase-orders/{poId}", poId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.message", is("Tra cứu chi tiết đơn mua hàng OEM thành công")))
                .andExpect(jsonPath("$.data.poId", is(poId.toString())))
                .andExpect(jsonPath("$.data.poNumber", is("PO-DETAIL-99999999999999999999")))
                .andExpect(jsonPath("$.data.totalQuantityOrdered", is(10)))
                .andExpect(jsonPath("$.data.totalQuantityReceived", is(4)))
                .andExpect(jsonPath("$.data.items[0].quantityPending", is(6)));

        verify(purchaseOrderService).getPurchaseOrderById(poId);
    }

    @Test
    @DisplayName("GET /api/v1/parts/purchase-orders/{poId} - Thất bại 404 Not Found khi đơn không tồn tại hoặc là Backorder")
    void testGetPurchaseOrderById_NotFound_Returns404() throws Exception {
        UUID nonExistingPoId = UUID.randomUUID();

        when(purchaseOrderService.getPurchaseOrderById(nonExistingPoId))
                .thenThrow(new ResourceNotFoundException("Không tìm thấy đơn mua hàng OEM bổ sung kho với poId: " + nonExistingPoId));

        mockMvc.perform(get("/api/v1/parts/purchase-orders/{poId}", nonExistingPoId))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.message", is("Không tìm thấy đơn mua hàng OEM bổ sung kho với poId: " + nonExistingPoId)));

        verify(purchaseOrderService).getPurchaseOrderById(nonExistingPoId);
    }

    @Test
    @DisplayName("POST /api/v1/parts/purchase-orders/{poId}/receive - Thành công 200 OK khi nhận hàng từng phần")
    void testReceivePurchaseOrder_Success() throws Exception {
        UUID poId = UUID.randomUUID();
        UUID partId = UUID.randomUUID();

        PartPurchaseOrderReceiveRequestDTO request = PartPurchaseOrderReceiveRequestDTO.builder()
                .referenceNumber("DN-OEM-2026-001")
                .notes("Nhận đợt 1 về kho")
                .items(List.of(
                        PartPurchaseOrderReceiveItemRequestDTO.builder()
                                .partNumber("PT-000001")
                                .quantity(10)
                                .unitCost(new BigDecimal("1350000.00"))
                                .build()
                ))
                .build();

        PartPurchaseOrderReceiveResponseDTO mockResponse = PartPurchaseOrderReceiveResponseDTO.builder()
                .poId(poId)
                .poNumber("PO-RCV-00000000000000000001")
                .orderStatus(PartPurchaseOrderStatus.IN_TRANSIT)
                .receivedAt(LocalDateTime.now())
                .referenceNumber("DN-OEM-2026-001")
                .fullyReceived(false)
                .totalQuantityReceivedThisTime(10)
                .items(List.of(
                        PartPurchaseOrderReceiveItemResponseDTO.builder()
                                .poItemId(1)
                                .partId(partId)
                                .partNumber("PT-000001")
                                .partName("Bộ má phanh Corolla Cross")
                                .quantityReceivedThisTime(10)
                                .totalQuantityReceived(10)
                                .quantityOrdered(20)
                                .remainingQuantity(10)
                                .previousQuantityOnHand(5)
                                .newQuantityOnHand(15)
                                .quantityAvailable(15)
                                .newUnitCost(new BigDecimal("1350000.00"))
                                .build()
                ))
                .build();

        when(purchaseOrderService.receivePurchaseOrder(eq(poId), any(PartPurchaseOrderReceiveRequestDTO.class)))
                .thenReturn(mockResponse);

        mockMvc.perform(post("/api/v1/parts/purchase-orders/{poId}/receive", poId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.message", is("Nhận hàng đơn mua hàng OEM bổ sung kho thành công")))
                .andExpect(jsonPath("$.data.poId", is(poId.toString())))
                .andExpect(jsonPath("$.data.orderStatus", is("IN_TRANSIT")))
                .andExpect(jsonPath("$.data.fullyReceived", is(false)))
                .andExpect(jsonPath("$.data.totalQuantityReceivedThisTime", is(10)))
                .andExpect(jsonPath("$.data.items[0].remainingQuantity", is(10)));

        verify(purchaseOrderService).receivePurchaseOrder(eq(poId), any(PartPurchaseOrderReceiveRequestDTO.class));
    }

    @Test
    @DisplayName("POST /api/v1/parts/purchase-orders/{poId}/receive - Thất bại 400 Bad Request khi danh sách items rỗng")
    void testReceivePurchaseOrder_EmptyItems_Returns400() throws Exception {
        UUID poId = UUID.randomUUID();
        PartPurchaseOrderReceiveRequestDTO request = PartPurchaseOrderReceiveRequestDTO.builder()
                .items(Collections.emptyList())
                .build();

        mockMvc.perform(post("/api/v1/parts/purchase-orders/{poId}/receive", poId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)));
    }

    @Test
    @DisplayName("POST /api/v1/parts/purchase-orders/{poId}/receive - Thất bại 400 Bad Request khi số lượng <= 0 hoặc unitCost âm")
    void testReceivePurchaseOrder_InvalidItem_Returns400() throws Exception {
        UUID poId = UUID.randomUUID();
        PartPurchaseOrderReceiveRequestDTO request = PartPurchaseOrderReceiveRequestDTO.builder()
                .items(List.of(
                        PartPurchaseOrderReceiveItemRequestDTO.builder()
                                .partNumber("PT-000001")
                                .quantity(0)
                                .unitCost(new BigDecimal("-100.00"))
                                .build()
                ))
                .build();

        mockMvc.perform(post("/api/v1/parts/purchase-orders/{poId}/receive", poId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)));
    }
}
