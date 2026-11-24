package com.mekong.parts.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.parts.common.exception.GlobalExceptionHandler;
import com.mekong.parts.common.exception.ResourceNotFoundException;
import com.mekong.parts.dto.StockInboundRequestDTO;
import com.mekong.parts.dto.StockInboundResponseDTO;
import com.mekong.parts.service.StockInboundService;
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

import java.math.BigDecimal;
import java.util.UUID;

import static org.hamcrest.Matchers.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@ExtendWith(MockitoExtension.class)
@DisplayName("Unit Test: REST Controller StockInboundController (MockMvc Độc lập)")
class StockInboundControllerUnitTest {

    @Mock
    private StockInboundService stockInboundService;

    @InjectMocks
    private StockInboundController stockInboundController;

    private MockMvc mockMvc;
    private ObjectMapper objectMapper;
    private UUID samplePartId;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(stockInboundController)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
        objectMapper = new ObjectMapper();
        samplePartId = UUID.randomUUID();
    }

    @Test
    @DisplayName("POST /preview thành công trả HTTP 200 kèm DTO tính toán mô phỏng")
    void testPreviewStockInbound_Success() throws Exception {
        StockInboundRequestDTO request = StockInboundRequestDTO.builder()
                .quantity(10)
                .unitCost(new BigDecimal("1200000.00"))
                .warehouseLocation("KHO-B-05")
                .referenceNumber("PO-2026-001")
                .notes("Nhập bổ sung đợt 1")
                .build();

        StockInboundResponseDTO responseDTO = StockInboundResponseDTO.builder()
                .partId(samplePartId)
                .partNumber("PT-000001")
                .previousQuantity(10)
                .addedQuantity(10)
                .newQuantityOnHand(20)
                .quantityAvailable(18)
                .previousUnitCost(new BigDecimal("1000000.00"))
                .newUnitCost(new BigDecimal("1100000.00"))
                .warehouseLocation("KHO-B-05")
                .referenceNumber("PO-2026-001")
                .notes("Nhập bổ sung đợt 1")
                .build();

        when(stockInboundService.previewStockInbound(eq(samplePartId), any(StockInboundRequestDTO.class)))
                .thenReturn(responseDTO);

        mockMvc.perform(post("/api/v1/parts/{id}/stock-in/preview", samplePartId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.message", containsString("thành công")))
                .andExpect(jsonPath("$.data.partId", is(samplePartId.toString())))
                .andExpect(jsonPath("$.data.partNumber", is("PT-000001")))
                .andExpect(jsonPath("$.data.addedQuantity", is(10)))
                .andExpect(jsonPath("$.data.newQuantityOnHand", is(20)))
                .andExpect(jsonPath("$.data.quantityAvailable", is(18)))
                .andExpect(jsonPath("$.data.newUnitCost", is(1100000.00)))
                .andExpect(jsonPath("$.data.warehouseLocation", is("KHO-B-05")))
                .andExpect(jsonPath("$.data.referenceNumber", is("PO-2026-001")))
                .andExpect(jsonPath("$.data.notes", is("Nhập bổ sung đợt 1")));
    }

    @Test
    @DisplayName("POST /preview với quantity <= 0 trả HTTP 400 Bad Request")
    void testPreviewStockInbound_InvalidQuantity() throws Exception {
        StockInboundRequestDTO request = StockInboundRequestDTO.builder()
                .quantity(0)
                .unitCost(new BigDecimal("100000.00"))
                .build();

        mockMvc.perform(post("/api/v1/parts/{id}/stock-in/preview", samplePartId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.message", containsString("Số lượng nhập kho phải lớn hơn 0")));
    }

    @Test
    @DisplayName("POST /preview với unitCost âm trả HTTP 400 Bad Request")
    void testPreviewStockInbound_NegativeUnitCost() throws Exception {
        StockInboundRequestDTO request = StockInboundRequestDTO.builder()
                .quantity(5)
                .unitCost(new BigDecimal("-50000.00"))
                .build();

        mockMvc.perform(post("/api/v1/parts/{id}/stock-in/preview", samplePartId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.message", containsString("không được âm")));
    }

    @Test
    @DisplayName("POST /preview với UUID không tồn tại trả HTTP 404 Not Found")
    void testPreviewStockInbound_NotFound() throws Exception {
        StockInboundRequestDTO request = StockInboundRequestDTO.builder()
                .quantity(5)
                .unitCost(new BigDecimal("100000.00"))
                .build();

        when(stockInboundService.previewStockInbound(eq(samplePartId), any(StockInboundRequestDTO.class)))
                .thenThrow(new ResourceNotFoundException("Không tìm thấy phụ tùng với ID: " + samplePartId));

        mockMvc.perform(post("/api/v1/parts/{id}/stock-in/preview", samplePartId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.message", containsString("Không tìm thấy phụ tùng")));
    }

    @Test
    @DisplayName("POST /preview với chuỗi UUID sai format trả HTTP 400 Bad Request")
    void testPreviewStockInbound_InvalidUUID() throws Exception {
        StockInboundRequestDTO request = StockInboundRequestDTO.builder()
                .quantity(5)
                .unitCost(new BigDecimal("100000.00"))
                .build();

        mockMvc.perform(post("/api/v1/parts/{id}/stock-in/preview", "not-a-valid-uuid")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.message", containsString("không hợp lệ")));
    }

    @Test
    @DisplayName("POST /stock-in thành công trả HTTP 200 kèm DTO và transactionId")
    void testImportStock_Success() throws Exception {
        UUID mockTxId = UUID.randomUUID();
        UUID mockStaffId = UUID.randomUUID();

        StockInboundRequestDTO request = StockInboundRequestDTO.builder()
                .quantity(10)
                .unitCost(new BigDecimal("1000000.00"))
                .referenceNumber("PO-2026-ACTIVATE")
                .performedBy(mockStaffId)
                .build();

        StockInboundResponseDTO responseDTO = StockInboundResponseDTO.builder()
                .partId(samplePartId)
                .partNumber("PT-000001")
                .previousQuantity(10)
                .addedQuantity(10)
                .newQuantityOnHand(20)
                .quantityAvailable(18)
                .previousUnitCost(new BigDecimal("900000.00"))
                .newUnitCost(new BigDecimal("950000.00"))
                .referenceNumber("PO-2026-ACTIVATE")
                .transactionId(mockTxId)
                .performedBy(mockStaffId)
                .build();

        when(stockInboundService.importStock(eq(samplePartId), any(StockInboundRequestDTO.class)))
                .thenReturn(responseDTO);

        mockMvc.perform(post("/api/v1/parts/{id}/stock-in", samplePartId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.message", containsString("thành công")))
                .andExpect(jsonPath("$.data.partId", is(samplePartId.toString())))
                .andExpect(jsonPath("$.data.transactionId", is(mockTxId.toString())))
                .andExpect(jsonPath("$.data.newQuantityOnHand", is(20)))
                .andExpect(jsonPath("$.data.performedBy", is(mockStaffId.toString())));
    }

    @Test
    @DisplayName("POST /stock-in ném IllegalArgumentException khi nhập trùng mã chứng từ trả HTTP 400 Bad Request")
    void testImportStock_DuplicateReference() throws Exception {
        StockInboundRequestDTO request = StockInboundRequestDTO.builder()
                .quantity(10)
                .unitCost(new BigDecimal("1000000.00"))
                .referenceNumber("PO-DUP-01")
                .build();

        when(stockInboundService.importStock(eq(samplePartId), any(StockInboundRequestDTO.class)))
                .thenThrow(new IllegalArgumentException("Mã chứng từ 'PO-DUP-01' đã được sử dụng"));

        mockMvc.perform(post("/api/v1/parts/{id}/stock-in", samplePartId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.message", containsString("đã được sử dụng")));
    }
}
