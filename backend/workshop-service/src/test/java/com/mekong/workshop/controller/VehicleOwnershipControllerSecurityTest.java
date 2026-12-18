package com.mekong.workshop.controller;

import com.mekong.workshop.dto.TransferVehicleOwnershipRequest;
import com.mekong.workshop.dto.TransferVehicleOwnershipResponse;
import com.mekong.workshop.dto.VehicleOwnershipHistoryDTO;
import com.mekong.workshop.dto.VehicleProfileDTO;
import com.mekong.workshop.service.VehicleService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = VehicleController.class)
@Import(com.mekong.workshop.config.SecurityConfig.class)
@TestPropertySource(properties = "workshop.cors.allowed-origins=http://localhost:5173")
class VehicleOwnershipControllerSecurityTest {
    private static final String VIN = "MHFBA3CD000990001";
    private static final String TRANSFER_URL = "/api/v1/services/vehicles/" + VIN + "/transfer-ownership";
    private static final String HISTORY_URL = "/api/v1/services/vehicles/" + VIN + "/ownership-history";
    private static final String VALID_BODY = """
            {
              "newCustomerId": "11111111-1111-4111-8111-111111111202",
              "newCustomerName": "Trần Thị Bích Ngọc",
              "newCustomerPhone": "0919333444",
              "reason": "Sang tên xe",
              "evidenceRef": "CC-2026-8899"
            }
            """;

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private VehicleService vehicleService;

    @Test
    void allowedRolesCanTransferOwnershipAndReadHistory() throws Exception {
        TransferVehicleOwnershipResponse sampleResponse = sampleResponse();
        when(vehicleService.transferOwnership(eq(VIN), any(TransferVehicleOwnershipRequest.class), any()))
                .thenReturn(sampleResponse);
        when(vehicleService.getOwnershipHistory(VIN))
                .thenReturn(List.of(sampleResponse.history()));

        for (String role : new String[]{
                "SERVICE_ADVISOR", "SERVICE_MANAGER", "ADMIN", "SYSTEM_ADMIN", "GENERAL_MANAGER"}) {
            mockMvc.perform(post(TRANSFER_URL)
                            .with(user("staff").roles(role))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(VALID_BODY))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.vehicle.vin").value(VIN))
                    .andExpect(jsonPath("$.history.toCustomerId")
                            .value("11111111-1111-4111-8111-111111111202"));

            mockMvc.perform(get(HISTORY_URL).with(user("staff").roles(role)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$[0].vin").value(VIN));
        }
    }

    @Test
    void unauthorizedAndForbiddenRolesAreRejected() throws Exception {
        for (String role : new String[]{
                "CUSTOMER", "CAR_SALES_STAFF", "SALES_MANAGER", "FOREMAN_QC",
                "TECHNICIAN", "WARRANTY_SPECIALIST"}) {
            mockMvc.perform(post(TRANSFER_URL)
                            .with(user("denied").roles(role))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(VALID_BODY))
                    .andExpect(status().isForbidden());

            mockMvc.perform(get(HISTORY_URL).with(user("denied").roles(role)))
                    .andExpect(status().isForbidden());
        }

        mockMvc.perform(post(TRANSFER_URL)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(VALID_BODY))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get(HISTORY_URL))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void missingNewCustomerIdReturnsBadRequest() throws Exception {
        mockMvc.perform(post(TRANSFER_URL)
                        .with(user("service.advisor").roles("SERVICE_ADVISOR"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"newCustomerName\":\"Thiếu UUID\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_REQUEST"));
    }

    private TransferVehicleOwnershipResponse sampleResponse() {
        UUID oldId = UUID.fromString("11111111-1111-4111-8111-111111111201");
        UUID newId = UUID.fromString("11111111-1111-4111-8111-111111111202");
        VehicleProfileDTO profile = new VehicleProfileDTO(
                VIN, "Toyota", "Corolla Cross", "1.8HEV", "60A-990.01",
                (short) 2026, "Trắng", 12_000,
                LocalDate.of(2029, 1, 15), 100_000,
                LocalDate.of(2026, 1, 15), "COROLLA-CROSS", 15_000,
                newId, "Trần Thị Bích Ngọc", "0919333444");
        VehicleOwnershipHistoryDTO history = new VehicleOwnershipHistoryDTO(
                UUID.fromString("99999999-9999-4999-8999-999999999901"),
                VIN, oldId, newId,
                "Nguyễn Văn An", "Trần Thị Bích Ngọc", "0919333444",
                OffsetDateTime.parse("2026-12-19T10:30:00+07:00"),
                "service.advisor", "Sang tên xe", "CC-2026-8899",
                OffsetDateTime.parse("2026-12-19T10:30:00+07:00"));
        return new TransferVehicleOwnershipResponse(profile, history);
    }
}
