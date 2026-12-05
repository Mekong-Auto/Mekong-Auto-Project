package com.mekong.parts.controller;

import com.mekong.parts.PartsServiceApplication;
import com.mekong.parts.entity.Part;
import com.mekong.parts.entity.PartInventory;
import com.mekong.parts.repository.PartInventoryRepository;
import com.mekong.parts.repository.PartRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.UUID;

import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(classes = PartsServiceApplication.class)
@AutoConfigureMockMvc
class PartCatalogControllerIT {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private PartRepository partRepository;

    @Autowired
    private PartInventoryRepository partInventoryRepository;

    @Test
    @DisplayName("GET /api/v1/parts trên database thật trả về HTTP 200 và cấu trúc phân trang hợp lệ")
    void testGetPartsIntegration() throws Exception {
        mockMvc.perform(get("/api/v1/parts")
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.page", is(0)))
                .andExpect(jsonPath("$.data.size", is(20)))
                .andExpect(jsonPath("$.data.totalElements", greaterThanOrEqualTo(0)))
                .andExpect(jsonPath("$.data.content").isArray());
    }

    @Test
    @DisplayName("GET /api/v1/parts phân trang với size=5 trả về đúng 5 phần tử nếu có dữ liệu")
    void testGetPartsPaginationSize() throws Exception {
        mockMvc.perform(get("/api/v1/parts")
                        .param("size", "5")
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.size", is(5)));
    }

    @Test
    @Transactional
    @DisplayName("Tra cứu chi tiết qua /api/v1/parts/{id} và /api/v1/parts/code/{code} với dữ liệu cô lập")
    void testGetPartDetailByIdAndCodeIsolated() throws Exception {
        String uniqueCode = "IT-CODE-" + UUID.randomUUID().toString().substring(0, 6);
        Part testPart = partRepository.saveAndFlush(Part.builder()
                .partNumber(uniqueCode)
                .partName("Lọc xăng Toyota kiểm thử tích hợp")
                .unit("Cái")
                .unitCost(new BigDecimal("120000.00"))
                .retailPrice(new BigDecimal("180000.00"))
                .warrantyMonths((short) 12)
                .minSafetyStock(5)
                .build());

        partInventoryRepository.saveAndFlush(PartInventory.builder()
                .partId(testPart.getPartId())
                .warehouseLocation("KHO-TEST-IT")
                .quantityOnHand(30)
                .quantityReserved(2)
                .build());

        // 1. Tra cứu theo UUID
        mockMvc.perform(get("/api/v1/parts/{id}", testPart.getPartId())
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.partId", is(testPart.getPartId().toString())))
                .andExpect(jsonPath("$.data.partNumber", is(uniqueCode)))
                .andExpect(jsonPath("$.data.warehouseLocation", is("KHO-TEST-IT")))
                .andExpect(jsonPath("$.data.stockStatus", is("IN_STOCK")));

        // 2. Tra cứu theo mã phụ tùng
        mockMvc.perform(get("/api/v1/parts/code/{partNumber}", uniqueCode)
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.partNumber", is(uniqueCode)))
                .andExpect(jsonPath("$.data.retailPrice", is(180000.00)));
    }

    @Test
    @DisplayName("GET /api/v1/parts/{id} với UUID không tồn tại trả HTTP 404")
    void testGetPartById_notFound() throws Exception {
        mockMvc.perform(get("/api/v1/parts/{id}", UUID.randomUUID())
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.message", containsString("Không tìm thấy")));
    }

    @Test
    @DisplayName("GET /api/v1/parts/code/{partNumber} với mã không tồn tại trả HTTP 404")
    void testGetPartByCode_notFound() throws Exception {
        mockMvc.perform(get("/api/v1/parts/code/{partNumber}", "PT-NOT-EXIST-999999")
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.message", containsString("Không tìm thấy")));
    }

    @Test
    @DisplayName("GET /api/v1/parts/{id} với ID sai định dạng UUID trả HTTP 400")
    void testGetPartById_invalidUUID() throws Exception {
        mockMvc.perform(get("/api/v1/parts/{id}", "invalid-uuid-abc")
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)));
    }

    @Test
    @DisplayName("GET /api/v1/parts với sort không hợp lệ trả HTTP 400")
    void testGetParts_invalidSort() throws Exception {
        mockMvc.perform(get("/api/v1/parts")
                        .param("sort", "unsupportedColumn,asc")
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.message", containsString("Trường sắp xếp không hợp lệ")));
    }
}
