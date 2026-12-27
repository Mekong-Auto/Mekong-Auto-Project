package com.mekong.workshop.controller;

import com.mekong.workshop.entity.MaintenancePackage;
import com.mekong.workshop.entity.ServiceOperation;
import com.mekong.workshop.service.MaintenancePackageService;
import com.mekong.workshop.service.ServiceOperationService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = {MaintenancePackageController.class, ServiceOperationController.class})
@Import(com.mekong.workshop.config.SecurityConfig.class)
@TestPropertySource(properties = "workshop.cors.allowed-origins=http://localhost:5173")
class ServicePricingCatalogSecurityTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private MaintenancePackageService maintenancePackageService;

    @MockBean
    private ServiceOperationService serviceOperationService;

    @Test
    void anonymousCanReadPublicMaintenancePackagesAndServiceOperations() throws Exception {
        MaintenancePackage pkg = new MaintenancePackage();
        pkg.setId(UUID.randomUUID());
        pkg.setCode("PM-10K");
        pkg.setName("Bảo dưỡng định kỳ 10.000 km");
        pkg.setMileageMilestone(10000);
        pkg.setEstimatedCost(new BigDecimal("1850000.00"));
        pkg.setActive(true);
        pkg.setCreatedAt(OffsetDateTime.parse("2026-12-20T08:00:00+07:00"));

        ServiceOperation op = new ServiceOperation();
        op.setId(UUID.randomUUID());
        op.setOperationCode("OP-OIL-CHANGE");
        op.setName("Thay dầu động cơ và lọc dầu");
        op.setCategory("MAINTENANCE");
        op.setStandardLaborHours(new BigDecimal("0.50"));
        op.setDefaultHourlyRate(new BigDecimal("350000.00"));
        op.setModel("COROLLA-CROSS");
        op.setActive(true);
        op.setCreatedAt(OffsetDateTime.parse("2026-12-20T08:00:00+07:00"));

        when(maintenancePackageService.list(null, "COROLLA-CROSS")).thenReturn(List.of(pkg));
        when(serviceOperationService.list("COROLLA-CROSS", null)).thenReturn(List.of(op));

        mockMvc.perform(get("/api/v1/services/maintenance-packages")
                        .param("model", "COROLLA-CROSS"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].code").value("PM-10K"))
                .andExpect(jsonPath("$[0].estimatedCost").value(1850000.00))
                .andExpect(jsonPath("$[0].active").value(true));

        mockMvc.perform(get("/api/v1/services/service-operations")
                        .param("model", "COROLLA-CROSS"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].operationCode").value("OP-OIL-CHANGE"))
                .andExpect(jsonPath("$[0].defaultHourlyRate").value(350000.00))
                .andExpect(jsonPath("$[0].model").value("COROLLA-CROSS"));
    }

    @Test
    void anonymousMutationOnPricingEndpointsRemainsUnauthorizedAndWriteRolesStayProtected() throws Exception {
        String body = "{\"code\":\"PM-50K\",\"name\":\"50k\",\"mileageMilestone\":50000,\"estimatedCost\":2000000}";

        mockMvc.perform(post("/api/v1/services/maintenance-packages")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(put("/api/v1/services/maintenance-packages")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(patch("/api/v1/services/maintenance-packages")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/v1/services/maintenance-packages"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/v1/services/service-operations")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(put("/api/v1/services/service-operations")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/v1/services/service-operations"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/v1/services/maintenance-packages")
                        .with(user("customer").roles("CUSTOMER"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isForbidden());
        verifyNoInteractions(maintenancePackageService, serviceOperationService);

        MaintenancePackage created = new MaintenancePackage();
        created.setId(UUID.randomUUID());
        created.setCode("PM-50K");
        created.setName("50k");
        created.setMileageMilestone(50000);
        when(maintenancePackageService.create(any())).thenReturn(created);

        mockMvc.perform(post("/api/v1/services/maintenance-packages")
                        .with(user("admin").roles("ADMIN"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.code").value("PM-50K"));
    }
}
