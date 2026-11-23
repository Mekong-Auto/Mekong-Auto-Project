package com.mekong.sales;

import com.mekong.sales.repository.*;
import com.mekong.sales.service.*;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.http.HttpMethod;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {"debug=false", "sales.security.dev-auth-enabled=true",
        "sales.vehicle.dev-jdbc-enabled=false",
        "sales.features.quotations-enabled=false",
        "sales.features.test-drives-enabled=false",
        "spring.autoconfigure.exclude=org.springframework.boot.autoconfigure.jdbc.DataSourceAutoConfiguration,org.springframework.boot.autoconfigure.orm.jpa.HibernateJpaAutoConfiguration"})
@AutoConfigureMockMvc @ActiveProfiles("dev")
class SalesFeatureGateIntegrationTest {
    private static final String ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    private static final String ACTOR = "11111111-1111-4111-8111-111111111103";
    @Autowired MockMvc mvc;
    @MockitoBean JdbcTemplate jdbc;
    @MockitoBean EntityManager entityManager;
    @MockitoBean CustomerRepository customers;
    @MockitoBean LeadRepository leads;
    @MockitoBean LeadAssignmentRepository assignments;
    @MockitoBean QuotationService quotations;
    @MockitoBean QuotationRepository quotationRepository;
    @MockitoBean TestDriveService testDrives;
    @MockitoBean ContractService contracts;

    @Test
    void allDisabledEndpointsReturn503BeforeBodyBindingOrServiceCalls() throws Exception {
        for (String[] route : new String[][] {
                {"8.5b", "GET", "test-drives"}, {"8.5b", "GET", "test-drives/" + ID},
                {"8.5b", "POST", "test-drives"}, {"8.5b", "PATCH", "test-drives/" + ID},
                {"8.5b", "PATCH", "test-drives/" + ID + "/status"},
                {"8.5b", "PATCH", "test-drives/" + ID + "/feedback"},
                {"8.5c", "GET", "quotations"}, {"8.5c", "GET", "quotations/" + ID},
                {"8.5c", "POST", "quotations"}, {"8.5c", "PATCH", "quotations/" + ID},
                {"8.5c", "POST", "quotations/" + ID + "/submit"},
                {"8.5c", "POST", "quotations/" + ID + "/approve"},
                {"8.5c", "POST", "quotations/" + ID + "/reject"},
                {"P8\u2032", "GET", "contracts"}, {"P8\u2032", "GET", "contracts/" + ID},
                {"P8\u2032", "POST", "contracts"}, {"P8\u2032", "PATCH", "contracts/" + ID},
                {"P8\u2032", "POST", "contracts/" + ID + "/cancel"}}) {
            String path = "/api/v1/sales/" + route[2];
            mvc.perform(request(HttpMethod.valueOf(route[1]), path)
                    .header("X-Dev-User-Id", ACTOR).header("X-Dev-Role", "SALES_MANAGER"))
                    .andExpect(status().isServiceUnavailable()).andExpect(jsonPath("$.length()").value(6))
                    .andExpect(jsonPath("$.status").value(503))
                    .andExpect(jsonPath("$.code").value("FEATURE_REALIGNING_IN_PROGRESS"))
                    .andExpect(jsonPath("$.details.reenablePhase").value(route[0]))
                    .andExpect(jsonPath("$.message").isString()).andExpect(jsonPath("$.timestamp").isString())
                    .andExpect(jsonPath("$.path").value(path));
        }
        verifyNoInteractions(quotations, testDrives, contracts);
    }

    @Test
    void authorizationTakesPrecedenceOverFeatureAvailability() throws Exception {
        String path = "/api/v1/sales/quotations/" + ID + "/approve";
        mvc.perform(request(HttpMethod.POST, path)).andExpect(status().isUnauthorized());
        mvc.perform(request(HttpMethod.POST, path).header("X-Dev-User-Id", ACTOR)
                .header("X-Dev-Role", "CAR_SALES_STAFF")).andExpect(status().isForbidden());
        verifyNoInteractions(quotations);
    }
}
