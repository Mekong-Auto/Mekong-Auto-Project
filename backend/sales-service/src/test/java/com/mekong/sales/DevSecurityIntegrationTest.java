package com.mekong.sales;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.sales.security.CurrentActor;
import java.util.HashSet;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "debug=false",
        "sales.security.dev-auth-enabled=true",
        "sales.vehicle.dev-jdbc-enabled=false",
        "sales.features.vin-reservations-enabled=false",
        "sales.features.quotations-enabled=false",
        "sales.features.test-drives-enabled=false",
        "spring.autoconfigure.exclude=org.springframework.boot.autoconfigure.jdbc.DataSourceAutoConfiguration,"
                + "org.springframework.boot.autoconfigure.orm.jpa.HibernateJpaAutoConfiguration"
})
@AutoConfigureMockMvc
@ActiveProfiles("dev")
@Import(SecurityTestEndpoints.class)
class DevSecurityIntegrationTest {
    private static final String USER = "11111111-1111-4111-8111-111111111111";
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;
    @MockitoBean com.mekong.sales.repository.RegistrationExpenseRepository registrationExpenses;
    @MockitoBean com.mekong.sales.repository.BankLoanDossierRepository bankLoanDossiers;
    @MockitoBean com.mekong.sales.repository.VehicleHandoverRepository handovers;
    @MockitoBean com.mekong.sales.repository.PreDeliveryAccessoryRequestRepository preDeliveryAccessoryRequests;
    @MockitoBean com.mekong.sales.repository.CustomerTestDriveRequestRepository customerTestDriveRequests;
    @MockitoBean com.mekong.sales.repository.PreDeliveryAccessoryItemRepository preDeliveryAccessoryItems;
    @MockitoBean com.mekong.sales.repository.PreDeliveryAccessoryOperationRepository preDeliveryAccessoryOperations;
    @MockitoBean com.mekong.sales.repository.LeadActivityRepository leadActivities;
    @MockitoBean JdbcTemplate jdbc;
    @MockitoBean com.mekong.sales.repository.VinReservationRepository vinReservations;
    @MockitoBean jakarta.persistence.EntityManager entityManager;
    @MockitoBean com.mekong.sales.repository.LeadAssignmentRepository leadAssignments;
    @MockitoBean com.mekong.sales.repository.ContractRepository contracts;
    @MockitoBean com.mekong.sales.repository.ContractItemRepository contractItems;
    @MockitoBean org.springframework.transaction.PlatformTransactionManager transactionManager;
    @MockitoBean com.mekong.sales.repository.CustomerRepository customers;
    @MockitoBean com.mekong.sales.repository.PromotionRepository promotions;
    @MockitoBean com.mekong.sales.repository.LeadRepository leads;
    @MockitoBean com.mekong.sales.repository.TestDriveRepository testDrives;
    @MockitoBean com.mekong.sales.repository.TestDriveLockRepository testDriveLocks;
    @MockitoBean com.mekong.sales.repository.QuotationRepository quotations;
    @org.springframework.boot.test.web.server.LocalServerPort int port;

    @Test
    void embeddedServerServesHealthOnLoopback() throws Exception {
        var client = java.net.http.HttpClient.newHttpClient();
        var request = java.net.http.HttpRequest.newBuilder(java.net.URI.create("http://127.0.0.1:" + port + "/health"))
                .GET().build();
        var response = client.send(request, java.net.http.HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(mapper.readTree(response.body()).at("/data/database").asText()).isEqualTo("UP");
    }

    @BeforeEach
    void databaseUp() { when(jdbc.queryForObject("SELECT 1", Integer.class)).thenReturn(1); }

    private MockHttpServletRequestBuilder staff(MockHttpServletRequestBuilder request) {
        return request.header("X-Dev-User-Id", USER).header("X-Dev-Role", "CAR_SALES_STAFF");
    }

    @Test
    void healthChecksDatabaseWithoutAuthentication() throws Exception {
        mvc.perform(get("/health")).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.service").value("sales-service"))
                .andExpect(jsonPath("$.data.database").value("UP"))
                .andExpect(jsonPath("$.meta").doesNotExist());
        when(jdbc.queryForObject("SELECT 1", Integer.class))
                .thenThrow(new DataAccessResourceFailureException("secret database URL"));
        var result = mvc.perform(get("/health")).andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("DATABASE_UNAVAILABLE")).andReturn();
        assertThat(result.getResponse().getContentAsString()).doesNotContain("secret", "jdbc:");
        assertError(result.getResponse().getContentAsString(), 503, "/health");
    }

    @Test
    void anonymousIsUnauthorizedAndAuthenticatedUnknownRouteIsNotFound() throws Exception {
        String path = "/api/v1/sales/not-implemented";
        var anonymous = mvc.perform(get(path)).andExpect(status().isUnauthorized()).andReturn();
        assertError(anonymous.getResponse().getContentAsString(), 401, path);
        var missing = mvc.perform(staff(get(path))).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND")).andReturn();
        assertError(missing.getResponse().getContentAsString(), 404, path);
    }

    @Test
    void methodSecurityRestrictsManagerActionAndActorUsesSecurityContext() throws Exception {
        var denied = mvc.perform(staff(get("/api/v1/sales/test-only/manager")))
                .andExpect(status().isForbidden()).andReturn();
        assertError(denied.getResponse().getContentAsString(), 403, "/api/v1/sales/test-only/manager");
        mvc.perform(get("/api/v1/sales/test-only/manager").header("X-Dev-User-Id", USER)
                .header("X-Dev-Role", "SALES_MANAGER")).andExpect(status().isOk());
        for (String role : CurrentActor.ALLOWED_ROLES) {
            mvc.perform(get("/api/v1/sales/test-only/actor").header("X-Dev-User-Id", USER)
                    .header("X-Dev-Role", role)).andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.userId").value(USER))
                    .andExpect(jsonPath("$.data.roles[0]").value(role));
        }
        mvc.perform(get("/api/v1/sales/test-only/actor")).andExpect(status().isUnauthorized());
    }

    @Test
    void vehicleCatalogReadIsLimitedToSalesRoles() throws Exception {
        String path = "/api/v1/sales/vehicle-catalog/models";
        for (String role : new String[]{"CAR_SALES_STAFF", "SALES_MANAGER", "GENERAL_MANAGER"}) {
            mvc.perform(get(path).header("X-Dev-User-Id", USER).header("X-Dev-Role", role))
                    .andExpect(status().isNotFound());
        }
        mvc.perform(get(path).header("X-Dev-User-Id", USER).header("X-Dev-Role", "CUSTOMER"))
                .andExpect(status().isForbidden());
    }

    @ParameterizedTest
    @ValueSource(strings = {"ADMIN", "SALES_STAFF", "ROLE_CAR_SALES_STAFF", "UNKNOWN", ""})
    void rejectsUnsupportedRoles(String role) throws Exception {
        mvc.perform(get("/api/v1/sales/test-only/actor").header("X-Dev-User-Id", USER)
                .header("X-Dev-Role", role)).andExpect(status().isUnauthorized());
    }

    @Test
    void rejectsIncompleteMalformedAndAmbiguousCredentials() throws Exception {
        mvc.perform(get("/health").header("X-Dev-Role", "CUSTOMER")).andExpect(status().isUnauthorized());
        mvc.perform(get("/health").header("X-Dev-User-Id", USER)).andExpect(status().isUnauthorized());
        mvc.perform(get("/health").header("X-Dev-User-Id", "1-1-1-1-1")
                .header("X-Dev-Role", "CUSTOMER")).andExpect(status().isUnauthorized());
        mvc.perform(staff(get("/health")).header("X-Dev-Role", "SALES_MANAGER"))
                .andExpect(status().isUnauthorized());
        mvc.perform(staff(get("/health")).header("Authorization", "Bearer invalid"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void errorsHaveStableShapeAndDoNotExposeInternals() throws Exception {
        mvc.perform(staff(post("/api/v1/sales/test-only/validation")).contentType("application/json")
                .content("{\"name\":\"\"}")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details.name").isArray());
        mvc.perform(staff(post("/api/v1/sales/test-only/validation")).contentType("application/json")
                .content("not json")).andExpect(status().isBadRequest());
        mvc.perform(staff(get("/api/v1/sales/test-only/conflict")))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("CONFLICT"));
        mvc.perform(staff(get("/api/v1/sales/test-only/unprocessable")))
                .andExpect(status().isUnprocessableEntity());
        var unexpected = mvc.perform(staff(get("/api/v1/sales/test-only/unexpected")))
                .andExpect(status().isInternalServerError()).andReturn();
        assertThat(unexpected.getResponse().getContentAsString()).doesNotContain("secret", "SQL", "password");
        assertError(unexpected.getResponse().getContentAsString(), 500, "/api/v1/sales/test-only/unexpected");
    }

    @Test
    void corsAllowsConfiguredOriginAndRejectsOtherOriginsAndHeaders() throws Exception {
        for (String method : new String[]{"PUT", "DELETE"}) {
            mvc.perform(options("/api/v1/sales/leads").header("Origin", "http://localhost:5173")
                    .header("Access-Control-Request-Method", method))
                    .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("CORS_REJECTED"));
        }
        mvc.perform(options("/health").header("Origin", "http://localhost:5173")
                .header("Access-Control-Request-Method", "GET")
                .header("Access-Control-Request-Headers", "X-Dev-Role,X-Dev-User-Id"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:5173"));
        var rejected = mvc.perform(options("/health").header("Origin", "https://untrusted.example")
                .header("Access-Control-Request-Method", "GET"))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("CORS_REJECTED"))
                .andExpect(header().doesNotExist("Access-Control-Allow-Origin")).andReturn();
        assertError(rejected.getResponse().getContentAsString(), 403, "/health");
        mvc.perform(get("/health").header("Origin", "https://untrusted.example"))
                .andExpect(status().isForbidden());
        for (String method : new String[]{"POST", "PATCH"}) {
            mvc.perform(options("/api/v1/sales/customers").header("Origin", "http://localhost:5173")
                    .header("Access-Control-Request-Method", method)
                    .header("Access-Control-Request-Headers", "Content-Type,Authorization,X-Dev-User-Id,X-Dev-Role"))
                    .andExpect(status().isOk())
                    .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:5173"))
                    .andExpect(header().string("Access-Control-Allow-Methods",
                            org.hamcrest.Matchers.containsString(method)))
                    .andExpect(header().string("Access-Control-Allow-Headers",
                            org.hamcrest.Matchers.allOf(org.hamcrest.Matchers.containsString("Content-Type"),
                                    org.hamcrest.Matchers.containsString("Authorization"))));
        }
        mvc.perform(options("/health").header("Origin", "http://localhost:5173")
                .header("Access-Control-Request-Method", "GET")
                .header("Access-Control-Request-Headers", "X-Unapproved"))
                .andExpect(status().isForbidden());
    }

    private void assertError(String body, int status, String path) throws Exception {
        var json = mapper.readTree(body);
        Set<String> names = new HashSet<>();
        json.fieldNames().forEachRemaining(names::add);
        assertThat(names).containsExactlyInAnyOrder("status", "code", "message", "details", "timestamp", "path");
        assertThat(json.get("status").asInt()).isEqualTo(status);
        assertThat(json.get("path").asText()).isEqualTo(path);
        java.time.Instant.parse(json.get("timestamp").asText());
    }
}
