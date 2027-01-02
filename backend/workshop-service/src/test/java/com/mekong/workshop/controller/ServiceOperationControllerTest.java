package com.mekong.workshop.controller;

import com.mekong.workshop.config.SecurityConfig;
import com.mekong.workshop.entity.ServiceOperation;
import com.mekong.workshop.repository.ServiceOperationRepository;
import com.mekong.workshop.service.ServiceOperationService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = ServiceOperationController.class)
@Import({SecurityConfig.class, ServiceOperationService.class})
@TestPropertySource(properties = "workshop.cors.allowed-origins=http://localhost:5173")
class ServiceOperationControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private ServiceOperationRepository repository;

    @Test
    void publicServiceOperationsEndpointNormalizesHiluxRevoVariantsToHilux() throws Exception {
        ServiceOperation op = new ServiceOperation();
        op.setId(UUID.randomUUID());
        op.setOperationCode("HILUX_REVO_DRIVELINE_INSPECTION");
        op.setName("Kiểm tra hệ truyền động Hilux");
        op.setCategory("DRIVETRAIN");
        op.setStandardLaborHours(new BigDecimal("1.00"));
        op.setDefaultHourlyRate(new BigDecimal("350000.00"));
        op.setModel("HILUX");
        op.setActive(true);
        when(repository.findActiveOperationsForModel("HILUX")).thenReturn(List.of(op));

        mockMvc.perform(get("/api/v1/services/service-operations")
                        .param("model", "HILUX-REVO"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].operationCode").value("HILUX_REVO_DRIVELINE_INSPECTION"))
                .andExpect(jsonPath("$[0].model").value("HILUX"));

        mockMvc.perform(get("/api/v1/services/service-operations")
                        .param("model", "HILUX REVO"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].model").value("HILUX"));

        verify(repository, times(2)).findActiveOperationsForModel("HILUX");
    }
}
