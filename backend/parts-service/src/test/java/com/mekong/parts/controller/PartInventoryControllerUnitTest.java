package com.mekong.parts.controller;

import com.mekong.parts.common.exception.GlobalExceptionHandler;
import com.mekong.parts.dto.PartInventoryDTO;
import com.mekong.parts.dto.StockStatus;
import com.mekong.parts.service.PartInventoryService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import static org.hamcrest.Matchers.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@ExtendWith(MockitoExtension.class)
@DisplayName("Unit Test: REST Controller PartInventoryController (MockMvc Độc lập)")
class PartInventoryControllerUnitTest {

    @Mock
    private PartInventoryService partInventoryService;

    @InjectMocks
    private PartInventoryController partInventoryController;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(partInventoryController)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    private PartInventoryDTO createSampleDTO(String partNumber, String location, int onHand, int reserved, int safetyStock) {
        int available = onHand - reserved;
        StockStatus status = available <= 0 ? StockStatus.OUT_OF_STOCK :
                (available <= safetyStock ? StockStatus.LOW_STOCK : StockStatus.IN_STOCK);

        return PartInventoryDTO.builder()
                .partId(UUID.randomUUID())
                .partNumber(partNumber)
                .partName("Lọc gió điều hòa Camry")
                .unit("Cái")
                .retailPrice(new BigDecimal("350000.00"))
                .warehouseLocation(location)
                .quantityOnHand(onHand)
                .quantityReserved(reserved)
                .quantityAvailable(available)
                .minSafetyStock(safetyStock)
                .stockStatus(status)
                .build();
    }

    @Test
    @DisplayName("GET /api/v1/parts/inventory trả HTTP 200 kèm envelope chuẩn hóa ApiResponse")
    void testGetInventoryDefault() throws Exception {
        PartInventoryDTO dto = createSampleDTO("PT-000001", "KHO-A-01", 100, 10, 20);
        PageImpl<PartInventoryDTO> page = new PageImpl<>(List.of(dto), PageRequest.of(0, 20), 1);

        when(partInventoryService.getInventory(eq(null), eq(null), eq(null), any())).thenReturn(page);

        mockMvc.perform(get("/api/v1/parts/inventory")
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.message", containsString("thành công")))
                .andExpect(jsonPath("$.data.content", hasSize(1)))
                .andExpect(jsonPath("$.data.content[0].partNumber", is("PT-000001")))
                .andExpect(jsonPath("$.data.content[0].warehouseLocation", is("KHO-A-01")))
                .andExpect(jsonPath("$.data.content[0].quantityOnHand", is(100)))
                .andExpect(jsonPath("$.data.content[0].quantityReserved", is(10)))
                .andExpect(jsonPath("$.data.content[0].quantityAvailable", is(90)))
                .andExpect(jsonPath("$.data.content[0].stockStatus", is("IN_STOCK")))
                .andExpect(jsonPath("$.data.totalElements", is(1)))
                .andExpect(jsonPath("$.data.totalPages", is(1)));
    }

    @Test
    @DisplayName("GET /api/v1/parts/inventory với bộ lọc status, location và keyword")
    void testGetInventoryWithFilters() throws Exception {
        PartInventoryDTO dto = createSampleDTO("PT-000002", "KHO-B-05", 15, 5, 20);
        PageImpl<PartInventoryDTO> page = new PageImpl<>(List.of(dto), PageRequest.of(0, 10), 1);

        when(partInventoryService.getInventory(eq(StockStatus.LOW_STOCK), eq("KHO-B"), eq("Camry"), any()))
                .thenReturn(page);

        mockMvc.perform(get("/api/v1/parts/inventory")
                        .param("status", "LOW_STOCK")
                        .param("location", "KHO-B")
                        .param("keyword", "Camry")
                        .param("page", "0")
                        .param("size", "10")
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.content[0].partNumber", is("PT-000002")))
                .andExpect(jsonPath("$.data.content[0].stockStatus", is("LOW_STOCK")));
    }

    @Test
    @DisplayName("GET /api/v1/parts/inventory/low-stock trả danh sách cảnh báo thiếu hụt")
    void testGetLowStockAlerts() throws Exception {
        PartInventoryDTO dto = createSampleDTO("PT-000099", "KHO-C-10", 12, 4, 15);
        PageImpl<PartInventoryDTO> page = new PageImpl<>(List.of(dto), PageRequest.of(0, 20), 1);

        when(partInventoryService.getLowStockAlerts(eq(null), eq(null), any())).thenReturn(page);

        mockMvc.perform(get("/api/v1/parts/inventory/low-stock")
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.content[0].partNumber", is("PT-000099")))
                .andExpect(jsonPath("$.data.content[0].quantityAvailable", is(8)))
                .andExpect(jsonPath("$.data.content[0].minSafetyStock", is(15)))
                .andExpect(jsonPath("$.data.content[0].stockStatus", is("LOW_STOCK")));
    }

    @Test
    @DisplayName("GET /api/v1/parts/inventory với sort hợp lệ (quantityAvailable,desc)")
    void testValidSort() throws Exception {
        PageImpl<PartInventoryDTO> page = new PageImpl<>(List.of(), PageRequest.of(0, 20), 0);
        when(partInventoryService.getInventory(any(), any(), any(), any())).thenReturn(page);

        mockMvc.perform(get("/api/v1/parts/inventory")
                        .param("sort", "quantityAvailable,desc")
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk());
    }

    @Test
    @DisplayName("GET /api/v1/parts/inventory ném 400 Bad Request khi thuộc tính sort không hợp lệ")
    void testInvalidSortThrowsBadRequest() throws Exception {
        mockMvc.perform(get("/api/v1/parts/inventory")
                        .param("sort", "unsupportedField,asc")
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.message", containsString("unsupportedField")));
    }

    @Test
    @DisplayName("GET /api/v1/parts/inventory ném 400 Bad Request khi enum status không tồn tại")
    void testInvalidStatusThrowsBadRequest() throws Exception {
        mockMvc.perform(get("/api/v1/parts/inventory")
                        .param("status", "INVALID_STATUS")
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.message", containsString("status")));
    }

    @Test
    @DisplayName("GET /api/v1/parts/inventory/reorder-suggestions trả HTTP 200 và danh sách đề xuất mặc định")
    void testGetReorderSuggestionsDefault() throws Exception {
        com.mekong.parts.dto.PartReorderSuggestionDTO dto = com.mekong.parts.dto.PartReorderSuggestionDTO.builder()
                .partId(UUID.randomUUID())
                .partNumber("PT-REORDER-001")
                .partName("Bơm nước động cơ")
                .unit("Cái")
                .commercialStatus(com.mekong.parts.dto.PartCommercialStatus.ACTIVE)
                .warehouseLocation("KHO-A-01")
                .quantityOnHand(10)
                .quantityReserved(5)
                .quantityAvailable(5)
                .minSafetyStock(20)
                .incomingQuantity(5)
                .suggestedOrderQuantity(10)
                .reason("Tồn khả dụng dưới định mức an toàn, hàng OEM đang về chỉ bù được một phần")
                .build();

        PageImpl<com.mekong.parts.dto.PartReorderSuggestionDTO> page =
                new PageImpl<>(List.of(dto), PageRequest.of(0, 20), 1);

        when(partInventoryService.getReorderSuggestions(eq(null), eq(null), eq(false), any()))
                .thenReturn(page);

        mockMvc.perform(get("/api/v1/parts/inventory/reorder-suggestions")
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.content", hasSize(1)))
                .andExpect(jsonPath("$.data.content[0].partNumber", is("PT-REORDER-001")))
                .andExpect(jsonPath("$.data.content[0].suggestedOrderQuantity", is(10)))
                .andExpect(jsonPath("$.data.content[0].incomingQuantity", is(5)))
                .andExpect(jsonPath("$.data.content[0].reason", containsString("bù được một phần")));
    }

    @Test
    @DisplayName("GET /api/v1/parts/inventory/reorder-suggestions với tham số onlySuggested, location và keyword")
    void testGetReorderSuggestionsWithFilters() throws Exception {
        PageImpl<com.mekong.parts.dto.PartReorderSuggestionDTO> page =
                new PageImpl<>(List.of(), PageRequest.of(0, 10), 0);

        when(partInventoryService.getReorderSuggestions(eq("KHO-B"), eq("Bơm"), eq(true), any()))
                .thenReturn(page);

        mockMvc.perform(get("/api/v1/parts/inventory/reorder-suggestions")
                        .param("location", "KHO-B")
                        .param("keyword", "Bơm")
                        .param("onlySuggested", "true")
                        .param("page", "0")
                        .param("size", "10")
                        .param("sort", "suggestedOrderQuantity,desc")
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.totalElements", is(0)));
    }
}
