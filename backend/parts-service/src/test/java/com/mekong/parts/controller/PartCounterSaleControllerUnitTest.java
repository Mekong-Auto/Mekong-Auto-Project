package com.mekong.parts.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.mekong.parts.common.exception.GlobalExceptionHandler;
import com.mekong.parts.common.exception.PartCounterSaleConflictException;
import com.mekong.parts.common.exception.ResourceNotFoundException;
import com.mekong.parts.dto.PageResponse;
import com.mekong.parts.dto.countersale.CounterSaleItemRequestDTO;
import com.mekong.parts.dto.countersale.CounterSaleItemResponseDTO;
import com.mekong.parts.dto.countersale.CounterSalePreviewItemResponseDTO;
import com.mekong.parts.dto.countersale.CounterSalePreviewRequestDTO;
import com.mekong.parts.dto.countersale.CounterSalePreviewResponseDTO;
import com.mekong.parts.dto.countersale.CounterSaleResponseDTO;
import com.mekong.parts.dto.countersale.CounterSaleSummaryResponseDTO;
import com.mekong.parts.dto.countersale.CreateCounterSaleRequestDTO;
import com.mekong.parts.service.PartCounterSaleService;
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
import java.time.LocalDateTime;
import java.util.Collections;
import java.util.List;
import java.util.UUID;

import static org.hamcrest.Matchers.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
@DisplayName("Unit Test: PartCounterSaleController (REST Endpoints & Validation)")
class PartCounterSaleControllerUnitTest {

    @Mock
    private PartCounterSaleService counterSaleService;

    @InjectMocks
    private PartCounterSaleController counterSaleController;

    private MockMvc mockMvc;
    private ObjectMapper objectMapper;

    private final UUID samplePartId = UUID.fromString("00000000-0000-0000-0000-000000000001");
    private final UUID sampleStaffId = UUID.fromString("11111111-1111-1111-1111-111111111111");
    private final UUID sampleSaleId = UUID.fromString("22222222-2222-2222-2222-222222222222");

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(counterSaleController)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
        objectMapper = new ObjectMapper();
        objectMapper.registerModule(new JavaTimeModule());
    }

    @Test
    @DisplayName("1. POST /preview: Thành công 200 OK với thông tin giá và tồn kho khả dụng")
    void testPreviewSale_Success() throws Exception {
        CounterSalePreviewRequestDTO request = CounterSalePreviewRequestDTO.builder()
                .items(List.of(new CounterSaleItemRequestDTO(samplePartId, 2)))
                .build();

        CounterSalePreviewResponseDTO responseDTO = CounterSalePreviewResponseDTO.builder()
                .totalAmount(new BigDecimal("440000.00"))
                .allAvailable(true)
                .items(List.of(CounterSalePreviewItemResponseDTO.builder()
                        .partId(samplePartId)
                        .partNumber("04152-YZZA6")
                        .partName("Lọc nhớt")
                        .unit("Cái")
                        .quantityRequested(2)
                        .quantityAvailable(10)
                        .unitPrice(new BigDecimal("220000.00"))
                        .totalPrice(new BigDecimal("440000.00"))
                        .available(true)
                        .shortageQuantity(0)
                        .build()))
                .build();

        when(counterSaleService.previewSale(any())).thenReturn(responseDTO);

        mockMvc.perform(post("/api/v1/parts/counter-sales/preview")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.allAvailable", is(true)))
                .andExpect(jsonPath("$.data.totalAmount", is(440000.00)))
                .andExpect(jsonPath("$.data.items", hasSize(1)));
    }

    @Test
    @DisplayName("2. POST /preview: Trả về 400 Bad Request khi danh sách items rỗng")
    void testPreviewSale_EmptyItems_Returns400() throws Exception {
        CounterSalePreviewRequestDTO request = CounterSalePreviewRequestDTO.builder()
                .items(Collections.emptyList())
                .build();

        mockMvc.perform(post("/api/v1/parts/counter-sales/preview")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)));
    }

    @Test
    @DisplayName("3. POST /: Tạo phiếu bán thành công trả về 201 Created")
    void testCreateSale_Success_Returns201() throws Exception {
        CreateCounterSaleRequestDTO request = CreateCounterSaleRequestDTO.builder()
                .warehouseStaffId(sampleStaffId)
                .items(List.of(new CounterSaleItemRequestDTO(samplePartId, 1)))
                .build();

        CounterSaleResponseDTO responseDTO = CounterSaleResponseDTO.builder()
                .saleId(sampleSaleId)
                .saleNumber("POS-20261125-0001")
                .warehouseStaffId(sampleStaffId)
                .totalAmount(new BigDecimal("220000.00"))
                .createdAt(LocalDateTime.now())
                .items(List.of(CounterSaleItemResponseDTO.builder()
                        .itemId(UUID.randomUUID())
                        .partId(samplePartId)
                        .partNumber("04152-YZZA6")
                        .partName("Lọc nhớt")
                        .unit("Cái")
                        .quantity(1)
                        .unitPrice(new BigDecimal("220000.00"))
                        .totalPrice(new BigDecimal("220000.00"))
                        .build()))
                .build();

        when(counterSaleService.createSale(any())).thenReturn(responseDTO);

        mockMvc.perform(post("/api/v1/parts/counter-sales")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.saleId", is(sampleSaleId.toString())))
                .andExpect(jsonPath("$.data.saleNumber", is("POS-20261125-0001")))
                .andExpect(jsonPath("$.data.totalAmount", is(220000.00)));
    }

    @Test
    @DisplayName("4. POST /: Trả về 400 Bad Request khi thiếu warehouseStaffId")
    void testCreateSale_MissingStaffId_Returns400() throws Exception {
        CreateCounterSaleRequestDTO request = CreateCounterSaleRequestDTO.builder()
                .warehouseStaffId(null)
                .items(List.of(new CounterSaleItemRequestDTO(samplePartId, 1)))
                .build();

        mockMvc.perform(post("/api/v1/parts/counter-sales")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)));
    }

    @Test
    @DisplayName("5. POST /: Trả về 409 Conflict khi thiếu tồn kho khả dụng")
    void testCreateSale_InsufficientStock_Returns409() throws Exception {
        CreateCounterSaleRequestDTO request = CreateCounterSaleRequestDTO.builder()
                .warehouseStaffId(sampleStaffId)
                .items(List.of(new CounterSaleItemRequestDTO(samplePartId, 100)))
                .build();

        when(counterSaleService.createSale(any()))
                .thenThrow(new PartCounterSaleConflictException("Phụ tùng '04152-YZZA6' không đủ tồn khả dụng"));

        mockMvc.perform(post("/api/v1/parts/counter-sales")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.message", containsString("không đủ tồn khả dụng")));
    }

    @Test
    @DisplayName("6. GET /{saleId}: Trả về 200 OK khi tìm thấy phiếu bán")
    void testGetSaleById_Success_Returns200() throws Exception {
        CounterSaleResponseDTO responseDTO = CounterSaleResponseDTO.builder()
                .saleId(sampleSaleId)
                .saleNumber("POS-20261125-0001")
                .warehouseStaffId(sampleStaffId)
                .totalAmount(new BigDecimal("220000.00"))
                .createdAt(LocalDateTime.now())
                .build();

        when(counterSaleService.getSaleById(sampleSaleId)).thenReturn(responseDTO);

        mockMvc.perform(get("/api/v1/parts/counter-sales/{saleId}", sampleSaleId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.saleId", is(sampleSaleId.toString())))
                .andExpect(jsonPath("$.data.saleNumber", is("POS-20261125-0001")));
    }

    @Test
    @DisplayName("7. GET /{saleId}: Trả về 404 Not Found khi không tìm thấy phiếu bán")
    void testGetSaleById_NotFound_Returns404() throws Exception {
        when(counterSaleService.getSaleById(sampleSaleId))
                .thenThrow(new ResourceNotFoundException("Không tìm thấy phiếu bán"));

        mockMvc.perform(get("/api/v1/parts/counter-sales/{saleId}", sampleSaleId))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success", is(false)));
    }

    @Test
    @DisplayName("8. GET /: Phân trang danh sách phiếu bán trả về 200 OK")
    void testGetSales_Pagination_Success() throws Exception {
        CounterSaleSummaryResponseDTO summary = CounterSaleSummaryResponseDTO.builder()
                .saleId(sampleSaleId)
                .saleNumber("POS-20261125-0001")
                .warehouseStaffId(sampleStaffId)
                .totalAmount(new BigDecimal("220000.00"))
                .totalItemCount(1)
                .createdAt(LocalDateTime.now())
                .build();

        PageResponse<CounterSaleSummaryResponseDTO> pageResponse = new PageResponse<>(
                List.of(summary), 0, 20, 1L, 1, true, true);

        when(counterSaleService.getSales(any(), any(), any(), any(), any(), any()))
                .thenReturn(pageResponse);

        mockMvc.perform(get("/api/v1/parts/counter-sales")
                        .param("page", "0")
                        .param("size", "20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.content", hasSize(1)))
                .andExpect(jsonPath("$.data.totalElements", is(1)));
    }
}
