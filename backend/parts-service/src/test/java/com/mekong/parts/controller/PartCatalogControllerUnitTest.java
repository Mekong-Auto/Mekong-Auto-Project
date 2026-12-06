package com.mekong.parts.controller;

import com.mekong.parts.common.exception.GlobalExceptionHandler;
import com.mekong.parts.common.exception.ResourceNotFoundException;
import com.mekong.parts.dto.CreatePartRequestDTO;
import com.mekong.parts.dto.PartCommercialStatus;
import com.mekong.parts.dto.PartDetailDTO;
import com.mekong.parts.dto.PartSummaryDTO;
import com.mekong.parts.dto.StockStatus;
import com.mekong.parts.dto.UpdatePartRequestDTO;
import com.mekong.parts.service.PartCatalogService;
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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@ExtendWith(MockitoExtension.class)
class PartCatalogControllerUnitTest {

    @Mock
    private PartCatalogService partCatalogService;

    @InjectMocks
    private PartCatalogController partCatalogController;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(partCatalogController)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    private PartSummaryDTO createSampleSummaryDTO(UUID id, String partNumber, String name) {
        return PartSummaryDTO.builder()
                .partId(id)
                .partNumber(partNumber)
                .partName(name)
                .unit("Cái")
                .retailPrice(new BigDecimal("250000.00"))
                .quantityOnHand(50)
                .quantityReserved(5)
                .quantityAvailable(45)
                .minSafetyStock(10)
                .stockStatus(StockStatus.IN_STOCK)
                .status(PartCommercialStatus.ACTIVE)
                .build();
    }

    private PartDetailDTO createSampleDetailDTO(UUID id, String partNumber, String name) {
        return PartDetailDTO.builder()
                .partId(id)
                .partNumber(partNumber)
                .partName(name)
                .unit("Cái")
                .unitCost(new BigDecimal("180000.00"))
                .retailPrice(new BigDecimal("250000.00"))
                .warrantyMonths((short) 12)
                .warehouseLocation("KHO-A-01-K1")
                .quantityOnHand(50)
                .quantityReserved(5)
                .quantityAvailable(45)
                .minSafetyStock(10)
                .stockStatus(StockStatus.IN_STOCK)
                .status(PartCommercialStatus.ACTIVE)
                .build();
    }

    @Test
    @DisplayName("GET /api/v1/parts mặc định trả HTTP 200 kèm cấu trúc phân trang và envelope ApiResponse")
    void getParts_defaultParams_returns200AndPageResponse() throws Exception {
        UUID id = UUID.randomUUID();
        PartSummaryDTO dto = createSampleSummaryDTO(id, "PT-000001", "Bugi Denso Iridium");
        PageImpl<PartSummaryDTO> page = new PageImpl<>(List.of(dto), PageRequest.of(0, 20), 1);

        when(partCatalogService.getPartsCatalog(eq(null), eq(null), any())).thenReturn(page);

        mockMvc.perform(get("/api/v1/parts")
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.message", containsString("thành công")))
                .andExpect(jsonPath("$.data.content", hasSize(1)))
                .andExpect(jsonPath("$.data.content[0].partNumber", is("PT-000001")))
                .andExpect(jsonPath("$.data.content[0].stockStatus", is("IN_STOCK")))
                .andExpect(jsonPath("$.data.page", is(0)))
                .andExpect(jsonPath("$.data.size", is(20)))
                .andExpect(jsonPath("$.data.totalElements", is(1)))
                .andExpect(jsonPath("$.data.totalPages", is(1)))
                .andExpect(jsonPath("$.data.first", is(true)))
                .andExpect(jsonPath("$.data.last", is(true)));
    }

    @Test
    @DisplayName("GET /api/v1/parts với keyword tìm kiếm trả HTTP 200")
    void getParts_withKeyword_returns200() throws Exception {
        UUID id = UUID.randomUUID();
        PartSummaryDTO dto = createSampleSummaryDTO(id, "PT-000005", "Lọc gió cabin Corolla");
        PageImpl<PartSummaryDTO> page = new PageImpl<>(List.of(dto), PageRequest.of(0, 10), 1);

        when(partCatalogService.getPartsCatalog(eq("Corolla"), eq(null), any())).thenReturn(page);

        mockMvc.perform(get("/api/v1/parts")
                        .param("keyword", "Corolla")
                        .param("page", "0")
                        .param("size", "10")
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.content[0].partName", containsString("Corolla")));
    }

    @Test
    @DisplayName("GET /api/v1/parts với status DISCONTINUED trả HTTP 200")
    void getParts_withStatusDiscontinued_returns200() throws Exception {
        UUID id = UUID.randomUUID();
        PartSummaryDTO dto = PartSummaryDTO.builder()
                .partId(id)
                .partNumber("PT-DISC-01")
                .partName("Lọc xăng ngừng kinh doanh")
                .unit("Cái")
                .retailPrice(new BigDecimal("100000.00"))
                .status(PartCommercialStatus.DISCONTINUED)
                .build();
        PageImpl<PartSummaryDTO> page = new PageImpl<>(List.of(dto), PageRequest.of(0, 10), 1);

        when(partCatalogService.getPartsCatalog(eq(null), eq(PartCommercialStatus.DISCONTINUED), any())).thenReturn(page);

        mockMvc.perform(get("/api/v1/parts")
                        .param("status", "DISCONTINUED")
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.content[0].partNumber", is("PT-DISC-01")))
                .andExpect(jsonPath("$.data.content[0].status", is("DISCONTINUED")));
    }

    @Test
    @DisplayName("GET /api/v1/parts với keyword và status kết hợp trả HTTP 200")
    void getParts_withKeywordAndStatus_returns200() throws Exception {
        UUID id = UUID.randomUUID();
        PartSummaryDTO dto = createSampleSummaryDTO(id, "PT-000005", "Lọc gió cabin Corolla");
        PageImpl<PartSummaryDTO> page = new PageImpl<>(List.of(dto), PageRequest.of(0, 10), 1);

        when(partCatalogService.getPartsCatalog(eq("Corolla"), eq(PartCommercialStatus.ACTIVE), any())).thenReturn(page);

        mockMvc.perform(get("/api/v1/parts")
                        .param("keyword", "Corolla")
                        .param("status", "ACTIVE")
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.content[0].partName", containsString("Corolla")));
    }

    @Test
    @DisplayName("GET /api/v1/parts với sort không hợp lệ trả HTTP 400 Bad Request")
    void getParts_invalidSortProperty_returns400() throws Exception {
        mockMvc.perform(get("/api/v1/parts")
                        .param("sort", "maliciousColumn,desc")
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.message", containsString("Trường sắp xếp không hợp lệ")));
    }

    @Test
    @DisplayName("GET /api/v1/parts với chiều sort không hợp lệ trả HTTP 400 Bad Request")
    void getParts_invalidSortDirection_returns400() throws Exception {
        mockMvc.perform(get("/api/v1/parts")
                        .param("sort", "partNumber,invalidDir")
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.message", containsString("Chiều sắp xếp không hợp lệ")));
    }

    @Test
    @DisplayName("GET /api/v1/parts với size vượt ngưỡng (>100) trả HTTP 400 Bad Request")
    void getParts_sizeTooLarge_returns400() throws Exception {
        when(partCatalogService.getPartsCatalog(eq(null), eq(null), any()))
                .thenThrow(new IllegalArgumentException("Kích thước trang (size) tối đa cho phép là 100"));

        mockMvc.perform(get("/api/v1/parts")
                        .param("size", "150")
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.message", containsString("tối đa cho phép là 100")));
    }

    @Test
    @DisplayName("GET /api/v1/parts/{id} thành công trả HTTP 200 và PartDetailDTO (T02)")
    void getPartById_success_returns200() throws Exception {
        UUID id = UUID.randomUUID();
        PartDetailDTO detail = createSampleDetailDTO(id, "PT-000010", "Dầu phanh DOT 4");

        when(partCatalogService.getPartDetailById(id)).thenReturn(detail);

        mockMvc.perform(get("/api/v1/parts/{id}", id)
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.partId", is(id.toString())))
                .andExpect(jsonPath("$.data.partNumber", is("PT-000010")))
                .andExpect(jsonPath("$.data.warehouseLocation", is("KHO-A-01-K1")))
                .andExpect(jsonPath("$.data.warrantyMonths", is(12)))
                .andExpect(jsonPath("$.data.unitCost", is(180000.00)));
    }

    @Test
    @DisplayName("GET /api/v1/parts/{id} không tìm thấy trả HTTP 404 Not Found")
    void getPartById_notFound_returns404() throws Exception {
        UUID id = UUID.randomUUID();
        when(partCatalogService.getPartDetailById(id))
                .thenThrow(new ResourceNotFoundException("Không tìm thấy phụ tùng với ID: " + id));

        mockMvc.perform(get("/api/v1/parts/{id}", id)
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.message", containsString("Không tìm thấy")));
    }

    @Test
    @DisplayName("GET /api/v1/parts/{id} với chuỗi UUID sai cú pháp trả HTTP 400 Bad Request")
    void getPartById_malformedUUID_returns400() throws Exception {
        mockMvc.perform(get("/api/v1/parts/{id}", "not-a-valid-uuid")
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.message", containsString("không hợp lệ")));
    }

    @Test
    @DisplayName("GET /api/v1/parts/code/{partNumber} thành công trả HTTP 200")
    void getPartByPartNumber_success_returns200() throws Exception {
        UUID id = UUID.randomUUID();
        PartDetailDTO detail = createSampleDetailDTO(id, "PT-000001", "Bộ má phanh Akebono");

        when(partCatalogService.getPartDetailByPartNumber("PT-000001")).thenReturn(detail);

        mockMvc.perform(get("/api/v1/parts/code/{partNumber}", "PT-000001")
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.partNumber", is("PT-000001")));
    }

    @Test
    @DisplayName("GET /api/v1/parts/code/{partNumber} không tìm thấy trả HTTP 404")
    void getPartByPartNumber_notFound_returns404() throws Exception {
        when(partCatalogService.getPartDetailByPartNumber("PT-999999"))
                .thenThrow(new ResourceNotFoundException("Không tìm thấy phụ tùng với mã: PT-999999"));

        mockMvc.perform(get("/api/v1/parts/code/{partNumber}", "PT-999999")
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.message", containsString("Không tìm thấy")));
    }

    @Test
    @DisplayName("POST /api/v1/parts thành công trả HTTP 201 Created (T01)")
    void createPart_validRequest_returns201() throws Exception {
        UUID id = UUID.randomUUID();
        PartDetailDTO detail = createSampleDetailDTO(id, "PT-009999", "Bugi Denso Mới");

        when(partCatalogService.createPart(any(CreatePartRequestDTO.class))).thenReturn(detail);

        String jsonPayload = """
                {
                    "partNumber": "PT-009999",
                    "partName": "Bugi Denso Mới",
                    "unit": "Cái",
                    "unitCost": 180000.00,
                    "retailPrice": 250000.00,
                    "warrantyMonths": 12,
                    "minSafetyStock": 10,
                    "warehouseLocation": "KHO-A-01-K1",
                    "initialQuantity": 50
                }
                """;

        mockMvc.perform(post("/api/v1/parts")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(jsonPayload)
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.message", containsString("thành công")))
                .andExpect(jsonPath("$.data.partNumber", is("PT-009999")));
    }

    @Test
    @DisplayName("PUT /api/v1/parts/{id} thành công trả HTTP 200 (T03)")
    void updatePart_validRequest_returns200() throws Exception {
        UUID id = UUID.randomUUID();
        PartDetailDTO detail = createSampleDetailDTO(id, "PT-000010", "Dầu phanh DOT 4 Nâng Cấp");

        when(partCatalogService.updatePart(eq(id), any(UpdatePartRequestDTO.class))).thenReturn(detail);

        String jsonPayload = """
                {
                    "partName": "Dầu phanh DOT 4 Nâng Cấp",
                    "unitCost": 190000.00,
                    "retailPrice": 270000.00
                }
                """;

        mockMvc.perform(put("/api/v1/parts/{id}", id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(jsonPayload)
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.partName", is("Dầu phanh DOT 4 Nâng Cấp")));
    }

    @Test
    @DisplayName("DELETE /api/v1/parts/{id} ngừng kinh doanh thành công trả HTTP 200 (T04)")
    void discontinuePart_returns200() throws Exception {
        UUID id = UUID.randomUUID();
        PartDetailDTO detail = PartDetailDTO.builder()
                .partId(id)
                .partNumber("PT-000010")
                .partName("Dầu phanh DOT 4")
                .unit("Chai")
                .unitCost(new BigDecimal("180000.00"))
                .retailPrice(new BigDecimal("250000.00"))
                .status(PartCommercialStatus.DISCONTINUED)
                .build();

        when(partCatalogService.discontinuePart(id)).thenReturn(detail);

        mockMvc.perform(delete("/api/v1/parts/{id}", id)
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.message", containsString("Ngừng kinh doanh")));
    }

    @Test
    @DisplayName("PATCH /api/v1/parts/{id}/status cập nhật trạng thái kinh doanh trả HTTP 200 (T05)")
    void updatePartStatus_reactivate_returns200() throws Exception {
        UUID id = UUID.randomUUID();
        PartDetailDTO detail = createSampleDetailDTO(id, "PT-000010", "Dầu phanh DOT 4");

        when(partCatalogService.updatePartStatus(eq(id), eq(PartCommercialStatus.ACTIVE))).thenReturn(detail);

        mockMvc.perform(patch("/api/v1/parts/{id}/status", id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\": \"ACTIVE\"}")
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.status", is("ACTIVE")));
    }
}
