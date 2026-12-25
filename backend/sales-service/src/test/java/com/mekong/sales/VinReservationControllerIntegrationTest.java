package com.mekong.sales;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.sales.repository.*;
import com.mekong.sales.service.VinReservationService;
import com.mekong.sales.exception.VinReservationException;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties={"debug=false","sales.security.dev-auth-enabled=true",
        "sales.vehicle.dev-jdbc-enabled=false",
        "sales.features.vin-reservations-enabled=true",
        "sales.features.quotations-enabled=false",
        "sales.features.test-drives-enabled=false",
        "spring.autoconfigure.exclude=org.springframework.boot.autoconfigure.jdbc.DataSourceAutoConfiguration,org.springframework.boot.autoconfigure.orm.jpa.HibernateJpaAutoConfiguration"})
@AutoConfigureMockMvc @ActiveProfiles("dev")
class VinReservationControllerIntegrationTest {
    private static final String BASE = "/api/v1/sales/vin-reservations";
    private static final UUID ID = UUID.fromString("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
    private static final String USER = "11111111-1111-4111-8111-111111111104";
    private static final String CREATE = "{\"leadId\":\"" + ID + "\",\"quotationId\":\"" + ID + "\",\"vin\":\"mr0ba8cd4n0024201\"}";
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;
    @MockitoBean com.mekong.sales.repository.RegistrationExpenseRepository registrationExpenses;
    @MockitoBean com.mekong.sales.repository.BankLoanDossierRepository bankLoanDossiers;
    @MockitoBean com.mekong.sales.repository.VehicleHandoverRepository handovers;
    @MockitoBean PreDeliveryAccessoryRequestRepository preDeliveryAccessoryRequests;
    @MockitoBean com.mekong.sales.repository.CustomerTestDriveRequestRepository customerTestDriveRequests;
    @MockitoBean PreDeliveryAccessoryItemRepository preDeliveryAccessoryItems;
    @MockitoBean PreDeliveryAccessoryOperationRepository preDeliveryAccessoryOperations;
    @MockitoBean com.mekong.sales.repository.LeadActivityRepository leadActivities;
    @MockitoBean JdbcTemplate jdbc;
    @MockitoBean com.mekong.sales.repository.VinReservationRepository vinReservations;
    @MockitoBean jakarta.persistence.EntityManager entityManager;
    @MockitoBean com.mekong.sales.repository.ContractRepository contracts;
    @MockitoBean com.mekong.sales.repository.ContractItemRepository contractItems;
    @MockitoBean org.springframework.transaction.PlatformTransactionManager transactionManager;
    @MockitoBean CustomerRepository customers;
    @MockitoBean LeadRepository leads;
    @MockitoBean LeadAssignmentRepository assignments;
    @MockitoBean TestDriveRepository appointments;
    @MockitoBean TestDriveLockRepository locks;
    @MockitoBean QuotationRepository quotations;
    @MockitoBean PromotionRepository promotions;
    @MockitoBean VinReservationService service;
    @MockitoBean com.mekong.sales.client.VehicleClient vehicle;

    @Test void enforcesAllRolesAndAnonymousOnEveryRoute() throws Exception {
        for (String role : new String[]{"CAR_SALES_STAFF", "SALES_MANAGER", "GENERAL_MANAGER", "FINANCE_CASHIER",
                "SYSTEM_ADMIN", "CUSTOMER", ""}) {
            boolean manager = "SALES_MANAGER".equals(role);
            boolean write = manager || "CAR_SALES_STAFF".equals(role);
            boolean read = write || Set.of("GENERAL_MANAGER","FINANCE_CASHIER").contains(role);
            int denied = role.isEmpty() ? 401 : 403;
            mvc.perform(auth(get(BASE), role)).andExpect(status().is(read ? 200 : denied));
            mvc.perform(auth(get(BASE + "/inventory"), role)).andExpect(status().is(read ? 200 : denied));
            mvc.perform(auth(get(BASE + "/" + ID), role)).andExpect(status().is(read ? 200 : denied));
            mvc.perform(auth(post(BASE).contentType("application/json").content(CREATE), role)).andExpect(status().is(write ? 201 : denied));
            mvc.perform(auth(post(BASE + "/" + ID + "/extend").contentType("application/json").content("{\"minutes\":1}"), role))
                    .andExpect(status().is(manager ? 200 : denied));
            mvc.perform(auth(post(BASE + "/" + ID + "/cancel"), role)).andExpect(status().is(write ? 200 : denied));
        }
        mvc.perform(auth(get(BASE + "?salesStaffId=" + USER), "CAR_SALES_STAFF")).andExpect(status().isForbidden());
    }

    @Test void validatesStrictRequestsAndMapsVehicleFailureToTheSixFieldEnvelope() throws Exception {
        for (String field : new String[]{"status", "depositId", "approvedByManagerId", "expiresAt", "salesStaffId"}) {
            String invalid = CREATE.substring(0, CREATE.length() - 1) + ",\"" + field + "\":null}";
            mvc.perform(auth(post(BASE).contentType("application/json").content(invalid), "SALES_MANAGER")).andExpect(status().isBadRequest());
        }
        mvc.perform(auth(post(BASE).contentType("application/json").content(CREATE.replace("mr0", "bad")), "SALES_MANAGER"))
                .andExpect(status().isBadRequest());
        for (String minutes : new String[]{"0", "1.5", "\"15\""}) {
            mvc.perform(auth(post(BASE + "/" + ID + "/extend").contentType("application/json")
                    .content("{\"minutes\":" + minutes + "}"), "SALES_MANAGER")).andExpect(status().isBadRequest());
        }
        verifyNoInteractions(service);
        var error = new VinReservationException(503, "VEHICLE_SERVICE_UNAVAILABLE");
        error.initCause(new java.sql.SQLException("jdbc:private SELECT password=secret"));
        when(service.create(any())).thenThrow(error);
        String response = mvc.perform(auth(post(BASE).contentType("application/json").content(CREATE), "SALES_MANAGER"))
                .andExpect(status().isServiceUnavailable()).andExpect(jsonPath("$.code").value("VEHICLE_SERVICE_UNAVAILABLE"))
                .andReturn().getResponse().getContentAsString();
        assertThat(mapper.readTree(response).size()).isEqualTo(6);
        assertThat(response).doesNotContain("jdbc:", "SELECT", "password", "secret");
    }

    private MockHttpServletRequestBuilder auth(MockHttpServletRequestBuilder request, String role) {
        if (!role.isEmpty()) request.header("X-Dev-Role", role).header("X-Dev-User-Id", USER);
        return request;
    }
}
