package com.mekong.workshop.controller;

import com.mekong.workshop.dto.AdminMasterDataRequests;
import com.mekong.workshop.entity.ServiceBay;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.exception.GlobalExceptionHandler;
import com.mekong.workshop.service.AdminMasterDataService;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = AdminMasterDataController.class)
@Import({AdminMasterDataController.class, GlobalExceptionHandler.class,
        AdminMasterDataControllerSecurityTest.SecurityTestConfiguration.class})
class AdminMasterDataControllerSecurityTest {
    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private AdminMasterDataService service;

    @Test
    void identityAdminAndGeneralManagerCanCreateServiceBay() throws Exception {
        ServiceBay bay = new ServiceBay();
        bay.setId((short) 1);
        bay.setBayNumber("BAY-TEST");
        bay.setActive(true);
        when(service.saveBay(eq(null), any())).thenReturn(bay);

        for (String role : List.of("ADMIN", "SYSTEM_ADMIN", "GENERAL_MANAGER")) {
            mockMvc.perform(post("/api/v1/services/admin/service-bays")
                            .with(user(role.toLowerCase()).roles(role))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"bayNumber\":\"BAY-TEST\",\"active\":true}"))
                    .andExpect(status().isCreated());
        }

        verify(service, times(3)).saveBay(eq(null), any());
    }

    @Test
    void adminCanUpdateServiceBayButStaffCannot() throws Exception {
        ServiceBay bay = new ServiceBay();
        bay.setId((short) 7);
        bay.setBayNumber("BAY-07");
        bay.setActive(true);
        when(service.saveBay(eq((short) 7), any())).thenReturn(bay);

        mockMvc.perform(put("/api/v1/services/admin/service-bays/7")
                        .with(user("admin").roles("ADMIN"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"bayNumber\":\"BAY-07\",\"active\":true}"))
                .andExpect(status().isOk());
        mockMvc.perform(put("/api/v1/services/admin/service-bays/7")
                        .with(user("advisor").roles("SERVICE_ADVISOR"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"bayNumber\":\"BAY-07\",\"active\":true}"))
                .andExpect(status().isForbidden());

        verify(service, times(1)).saveBay(eq((short) 7), any());
    }

    @Test
    void foremanServiceManagerAdminAndSystemAdminCanToggleServiceBay() throws Exception {
        ServiceBay bay = new ServiceBay();
        bay.setId((short) 7);
        bay.setBayNumber("BAY-07");
        bay.setActive(false);
        when(service.setBayActive((short) 7, false)).thenReturn(bay);

        for (String role : List.of(
                "FOREMAN_QC", "SERVICE_MANAGER", "ADMIN", "SYSTEM_ADMIN", "GENERAL_MANAGER")) {
            mockMvc.perform(patch("/api/v1/services/admin/service-bays/7/active")
                            .with(user(role.toLowerCase()).roles(role))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"active\":false}"))
                    .andExpect(status().isOk());
        }
        mockMvc.perform(patch("/api/v1/services/admin/service-bays/7/active")
                        .with(user("advisor").roles("SERVICE_ADVISOR"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"active\":false}"))
                .andExpect(status().isForbidden());

        verify(service, times(5)).setBayActive((short) 7, false);
    }

    @Test
    void staffAndCustomerCannotAccessAdminCatalog() throws Exception {
        mockMvc.perform(get("/api/v1/services/admin/service-bays")
                        .with(user("advisor").roles("SERVICE_ADVISOR")))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/services/admin/service-bays")
                        .with(user("technician").roles("TECHNICIAN")))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/services/admin/service-bays")
                        .with(user("customer").roles("CUSTOMER")))
                .andExpect(status().isForbidden());

        verifyNoInteractions(service);
    }

    @Test
    void identityAdminAndGeneralManagerCanReadCatalogWhileStaffCannotUseManagementReadEndpoint()
            throws Exception {
        when(service.listBays()).thenReturn(List.of());
        for (String role : List.of("ADMIN", "SYSTEM_ADMIN", "GENERAL_MANAGER")) {
            mockMvc.perform(get("/api/v1/services/admin/service-bays")
                            .with(user(role.toLowerCase()).roles(role)))
                    .andExpect(status().isOk());
        }
        mockMvc.perform(get("/api/v1/services/admin/service-bays")
                        .with(user("foreman").roles("FOREMAN_QC")))
                .andExpect(status().isForbidden());

        verify(service, times(3)).listBays();
    }

    @Test
    void warrantySpecialistCanManageWarrantyAndRecallCatalogsButNotWorkshopCatalog() throws Exception {
        when(service.listWarrantyPolicies()).thenReturn(List.of());
        when(service.listRecallCampaigns()).thenReturn(List.of());

        mockMvc.perform(get("/api/v1/services/admin/warranty-policies")
                        .with(user("warranty").roles("WARRANTY_SPECIALIST")))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/services/admin/recall-campaigns")
                        .with(user("warranty").roles("WARRANTY_SPECIALIST")))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/services/admin/service-bays")
                        .with(user("warranty").roles("WARRANTY_SPECIALIST")))
                .andExpect(status().isForbidden());

        verify(service).listWarrantyPolicies();
        verify(service).listRecallCampaigns();
        verify(service, never()).listBays();
    }

    @Test
    void createServiceBaySerializesDefaultBayTypeAndMapsInvalidBayTypeToBadRequest() throws Exception {
        ServiceBay created = new ServiceBay();
        created.setId((short) 26);
        created.setBayNumber("BAY-26");
        created.setActive(true);
        when(service.saveBay(eq(null), any()))
                .thenReturn(created)
                .thenThrow(new BusinessException(HttpStatus.BAD_REQUEST, "BAY_TYPE_INVALID",
                        "Loại khoang không hợp lệ."));

        mockMvc.perform(post("/api/v1/services/admin/service-bays")
                        .with(user("admin").roles("ADMIN"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"bayNumber\":\"BAY-26\",\"active\":true}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.bayNumber").value("BAY-26"))
                .andExpect(jsonPath("$.bayType").value("QUICK_SERVICE"));

        mockMvc.perform(post("/api/v1/services/admin/service-bays")
                        .with(user("admin").roles("ADMIN"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"bayNumber\":\"BAY-27\",\"bayType\":\"INVALID_BAY\",\"active\":true}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.code").value("BAY_TYPE_INVALID"));

        ArgumentCaptor<AdminMasterDataRequests.ServiceBayRequest> captor =
                ArgumentCaptor.forClass(AdminMasterDataRequests.ServiceBayRequest.class);
        verify(service, times(2)).saveBay(eq(null), captor.capture());
        assertNull(captor.getAllValues().get(0).bayType());
        assertEquals("INVALID_BAY", captor.getAllValues().get(1).bayType());
    }

    @Configuration
    @EnableWebSecurity
    @EnableMethodSecurity
    static class SecurityTestConfiguration {
        @org.springframework.context.annotation.Bean
        SecurityFilterChain testSecurityFilterChain(HttpSecurity http) throws Exception {
            return http.csrf(csrf -> csrf.disable())
                    .authorizeHttpRequests(authorize -> authorize.anyRequest().authenticated())
                    .build();
        }

        @org.springframework.context.annotation.Bean
        UserDetailsService testUsers() {
            return new InMemoryUserDetailsManager(
                    User.withUsername("admin").password("{noop}password").roles("ADMIN").build(),
                    User.withUsername("advisor").password("{noop}password").roles("SERVICE_ADVISOR").build(),
                    User.withUsername("technician").password("{noop}password").roles("TECHNICIAN").build(),
                    User.withUsername("customer").password("{noop}password").roles("CUSTOMER").build(),
                    User.withUsername("foreman").password("{noop}password").roles("FOREMAN_QC").build(),
                    User.withUsername("service_manager").password("{noop}password")
                            .roles("SERVICE_MANAGER").build(),
                    User.withUsername("system_admin").password("{noop}password")
                            .roles("SYSTEM_ADMIN").build(),
                    User.withUsername("warranty").password("{noop}password")
                            .roles("WARRANTY_SPECIALIST").build());
        }
    }
}
