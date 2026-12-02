package com.mekong.parts.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.parts.common.exception.PartSubstituteConflictException;
import com.mekong.parts.common.exception.ResourceNotFoundException;
import com.mekong.parts.dto.StockStatus;
import com.mekong.parts.dto.substitute.PartSubstituteCreateRequestDTO;
import com.mekong.parts.dto.substitute.PartSubstituteItemResponseDTO;
import com.mekong.parts.dto.substitute.PartSubstituteResponseDTO;
import com.mekong.parts.dto.substitute.PartSubstituteUpdateRequestDTO;
import com.mekong.parts.service.PartSubstituteService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import com.mekong.parts.config.SecurityConfig;
import org.springframework.context.annotation.Import;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(PartSubstituteController.class)
@Import(SecurityConfig.class)
@DisplayName("Unit Test: PartSubstituteController (MockMvc Độc lập)")
class PartSubstituteControllerUnitTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private PartSubstituteService substituteService;

    @Test
    @DisplayName("POST /api/v1/parts/{partId}/substitutes -> 201 Created")
    void testCreateSubstitute_Success() throws Exception {
        UUID partId = UUID.randomUUID();
        UUID subId = UUID.randomUUID();

        PartSubstituteCreateRequestDTO request = PartSubstituteCreateRequestDTO.builder()
                .substitutePartId(subId)
                .notes("Tương thích chuẩn OEM")
                .bidirectional(false)
                .build();

        PartSubstituteResponseDTO response = PartSubstituteResponseDTO.builder()
                .partId(partId)
                .partNumber("PT-000001")
                .substitutePartId(subId)
                .substitutePartNumber("PT-000002")
                .notes("Tương thích chuẩn OEM")
                .bidirectional(false)
                .build();

        when(substituteService.createSubstitute(eq(partId), any())).thenReturn(response);

        mockMvc.perform(post("/api/v1/parts/{partId}/substitutes", partId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.partNumber", is("PT-000001")))
                .andExpect(jsonPath("$.data.substitutePartNumber", is("PT-000002")));
    }

    @Test
    @DisplayName("POST /api/v1/parts/{partId}/substitutes: Xung đột quan hệ -> 409 Conflict")
    void testCreateSubstitute_Conflict_409() throws Exception {
        UUID partId = UUID.randomUUID();
        UUID subId = UUID.randomUUID();

        PartSubstituteCreateRequestDTO request = PartSubstituteCreateRequestDTO.builder()
                .substitutePartId(subId)
                .build();

        when(substituteService.createSubstitute(eq(partId), any()))
                .thenThrow(new PartSubstituteConflictException("Quan hệ thay thế đã tồn tại"));

        mockMvc.perform(post("/api/v1/parts/{partId}/substitutes", partId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("Quan hệ thay thế đã tồn tại")));
    }

    @Test
    @DisplayName("POST /api/v1/parts/{partId}/substitutes: Thiếu substitutePartId -> 400 Bad Request")
    void testCreateSubstitute_ValidationFailed_400() throws Exception {
        UUID partId = UUID.randomUUID();
        PartSubstituteCreateRequestDTO request = new PartSubstituteCreateRequestDTO(); // thiếu substitutePartId

        mockMvc.perform(post("/api/v1/parts/{partId}/substitutes", partId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("GET /api/v1/parts/{partId}/substitutes -> 200 OK")
    void testGetSubstitutesByPartId_Success() throws Exception {
        UUID partId = UUID.randomUUID();
        UUID subId = UUID.randomUUID();

        PartSubstituteItemResponseDTO item = PartSubstituteItemResponseDTO.builder()
                .substitutePartId(subId)
                .substitutePartNumber("PT-000002")
                .substitutePartName("Bugi Denso")
                .unit("Cái")
                .retailPrice(new BigDecimal("410000.00"))
                .quantityOnHand(10)
                .quantityReserved(2)
                .quantityAvailable(8)
                .stockStatus(StockStatus.IN_STOCK)
                .warehouseLocation("KHO-A1")
                .notes("Chuẩn tương thích cao")
                .build();

        when(substituteService.getSubstitutesByPartId(partId, false)).thenReturn(List.of(item));

        mockMvc.perform(get("/api/v1/parts/{partId}/substitutes", partId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].substitutePartNumber", is("PT-000002")))
                .andExpect(jsonPath("$.data[0].quantityAvailable", is(8)));
    }

    @Test
    @DisplayName("GET /api/v1/parts/code/{partNumber}/substitutes -> 200 OK")
    void testGetSubstitutesByPartNumber_Success() throws Exception {
        String partNumber = "PT-000001";
        UUID subId = UUID.randomUUID();

        PartSubstituteItemResponseDTO item = PartSubstituteItemResponseDTO.builder()
                .substitutePartId(subId)
                .substitutePartNumber("PT-000002")
                .quantityAvailable(5)
                .build();

        when(substituteService.getSubstitutesByPartNumber(partNumber, false)).thenReturn(List.of(item));

        mockMvc.perform(get("/api/v1/parts/code/{partNumber}/substitutes", partNumber))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].substitutePartNumber", is("PT-000002")));
    }

    @Test
    @DisplayName("PUT /api/v1/parts/{partId}/substitutes/{substitutePartId} -> 200 OK")
    void testUpdateSubstituteNotes_Success() throws Exception {
        UUID partId = UUID.randomUUID();
        UUID subId = UUID.randomUUID();

        PartSubstituteUpdateRequestDTO request = PartSubstituteUpdateRequestDTO.builder()
                .notes("Cập nhật ghi chú mới")
                .build();

        PartSubstituteResponseDTO response = PartSubstituteResponseDTO.builder()
                .partId(partId)
                .substitutePartId(subId)
                .notes("Cập nhật ghi chú mới")
                .build();

        when(substituteService.updateSubstituteNotes(eq(partId), eq(subId), any())).thenReturn(response);

        mockMvc.perform(put("/api/v1/parts/{partId}/substitutes/{substitutePartId}", partId, subId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.notes", is("Cập nhật ghi chú mới")));
    }

    @Test
    @DisplayName("DELETE /api/v1/parts/{partId}/substitutes/{substitutePartId} -> 200 OK")
    void testDeleteSubstitute_Success() throws Exception {
        UUID partId = UUID.randomUUID();
        UUID subId = UUID.randomUUID();

        doNothing().when(substituteService).deleteSubstitute(partId, subId, false);

        mockMvc.perform(delete("/api/v1/parts/{partId}/substitutes/{substitutePartId}", partId, subId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)));
    }

    @Test
    @DisplayName("DELETE /api/v1/parts/{partId}/substitutes/{substitutePartId}: Không tìm thấy -> 404 Not Found")
    void testDeleteSubstitute_NotFound_404() throws Exception {
        UUID partId = UUID.randomUUID();
        UUID subId = UUID.randomUUID();

        doThrow(new ResourceNotFoundException("Không tìm thấy quan hệ thay thế"))
                .when(substituteService).deleteSubstitute(partId, subId, false);

        mockMvc.perform(delete("/api/v1/parts/{partId}/substitutes/{substitutePartId}", partId, subId))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success", is(false)));
    }
}
