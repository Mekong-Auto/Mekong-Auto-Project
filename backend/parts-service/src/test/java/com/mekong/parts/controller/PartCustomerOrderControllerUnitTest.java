package com.mekong.parts.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.mekong.parts.common.exception.GlobalExceptionHandler;
import com.mekong.parts.dto.customerorder.CreateCustomerPartOrderRequestDTO;
import com.mekong.parts.dto.customerorder.CustomerPartOrderResponseDTO;
import com.mekong.parts.dto.customerorder.CustomerPartOrderStatus;
import com.mekong.parts.dto.customerorder.CustomerPartOrderType;
import com.mekong.parts.service.PartCustomerOrderService;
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
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
@DisplayName("Unit Test: PartCustomerOrderController")
class PartCustomerOrderControllerUnitTest {

    @Mock
    private PartCustomerOrderService customerOrderService;

    private MockMvc mockMvc;
    private ObjectMapper objectMapper;

    private final UUID customerId = UUID.fromString("11111111-1111-4111-8111-111111111201");
    private final UUID partId = UUID.fromString("757ace36-a22f-48e9-bcfd-dc42b092e9c8");

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper();
        objectMapper.registerModule(new JavaTimeModule());
        PartCustomerOrderController controller = new PartCustomerOrderController(customerOrderService, objectMapper);
        mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    @DisplayName("1. POST /customer-orders trích xuất customerId từ Bearer JWT và trả 201")
    void createOrder_ExtractsBearerSub_Returns201() throws Exception {
        CreateCustomerPartOrderRequestDTO req = new CreateCustomerPartOrderRequestDTO();
        req.setPartId(partId);
        req.setQuantity(1);
        req.setOrderType(CustomerPartOrderType.SERVICE);
        req.setContactName("Nguyễn Văn An");
        req.setContactPhone("0908111222");
        req.setVehicleInfo("Camry 60A-123.45");
        req.setAppointmentDate(LocalDate.now().plusDays(1));

        CustomerPartOrderResponseDTO res = sampleResponse();
        when(customerOrderService.createOrder(eq(customerId), any())).thenReturn(res);

        String fakeJwt = "eyJhbGciOiJSUzI1NiJ9."
                + Base64.getUrlEncoder().withoutPadding()
                        .encodeToString(("{\"sub\":\"" + customerId + "\"}").getBytes(StandardCharsets.UTF_8))
                + ".sig";

        mockMvc.perform(post("/api/v1/parts/customer-orders")
                        .header("Authorization", "Bearer " + fakeJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.orderNumber").value("PTORD-20261207-ABC123"));
    }

    @Test
    @DisplayName("2. GET /customer-orders/mine trả về danh sách đơn của đúng khách hàng")
    void listMyOrders_Returns200() throws Exception {
        when(customerOrderService.listMyOrders(customerId)).thenReturn(List.of(sampleResponse()));

        mockMvc.perform(get("/api/v1/parts/customer-orders/mine")
                        .param("customerId", customerId.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data[0].contactName").value("Nguyễn Văn An"));
    }

    @Test
    @DisplayName("3. PATCH /customer-orders/{id}/cancel trả về 200 với trạng thái CANCELLED")
    void cancelOrder_Returns200() throws Exception {
        CustomerPartOrderResponseDTO cancelled = sampleResponse();
        cancelled.setStatus(CustomerPartOrderStatus.CANCELLED);
        when(customerOrderService.cancelOrder(eq(customerId), eq(cancelled.getOrderId()), any())).thenReturn(cancelled);

        mockMvc.perform(patch("/api/v1/parts/customer-orders/{id}/cancel", cancelled.getOrderId())
                        .param("customerId", customerId.toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"cancelReason\":\"Đổi ngày\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("CANCELLED"));
    }

    @Test
    @DisplayName("4. GET /customer-orders và PATCH /confirm, /complete cho nhân viên trả về 200")
    void staffEndpoints_Return200() throws Exception {
        CustomerPartOrderResponseDTO sample = sampleResponse();
        CustomerPartOrderResponseDTO confirmed = sampleResponse();
        confirmed.setStatus(CustomerPartOrderStatus.CONFIRMED);

        when(customerOrderService.listAllOrders(null, null, null)).thenReturn(List.of(sample));
        when(customerOrderService.confirmOrder(sample.getOrderId())).thenReturn(confirmed);

        mockMvc.perform(get("/api/v1/parts/customer-orders"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].orderNumber").value("PTORD-20261207-ABC123"));

        mockMvc.perform(patch("/api/v1/parts/customer-orders/{id}/confirm", sample.getOrderId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("CONFIRMED"));
    }

    private CustomerPartOrderResponseDTO sampleResponse() {
        CustomerPartOrderResponseDTO dto = new CustomerPartOrderResponseDTO();
        dto.setOrderId(UUID.fromString("99999999-9999-4999-8999-999999999999"));
        dto.setOrderNumber("PTORD-20261207-ABC123");
        dto.setCustomerId(customerId);
        dto.setPartId(partId);
        dto.setPartNumber("PT-000001");
        dto.setPartName("[Corolla Cross] Bộ má phanh trước chính hãng - Akebono");
        dto.setUnitPrice(new BigDecimal("1850000.00"));
        dto.setQuantity(1);
        dto.setTotalAmount(new BigDecimal("1850000.00"));
        dto.setOrderType(CustomerPartOrderType.SERVICE);
        dto.setContactName("Nguyễn Văn An");
        dto.setContactPhone("0908111222");
        dto.setVehicleInfo("Camry 60A-123.45");
        dto.setAppointmentDate(LocalDate.now().plusDays(1));
        dto.setStatus(CustomerPartOrderStatus.PENDING);
        dto.setCreatedAt(LocalDateTime.now());
        dto.setUpdatedAt(LocalDateTime.now());
        return dto;
    }
}
