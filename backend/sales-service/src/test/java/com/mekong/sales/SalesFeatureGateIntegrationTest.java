package com.mekong.sales;

import com.mekong.sales.client.VehicleClient;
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
        "sales.vehicle.dev-jdbc-enabled=true",
        "spring.datasource.url=jdbc:postgresql://localhost:5432/mekong_sales",
        "spring.datasource.username=test", "spring.datasource.password=test",
        "sales.features.vin-reservations-enabled=false",
        "sales.features.contracts-enabled=false",
        "sales.features.bank-loan-dossiers-enabled=false",
        "sales.features.vehicle-handovers-enabled=false",
        "sales.features.finance-confirmations-enabled=false",
        "sales.features.analytics-enabled=false",
        "sales.features.customer-progress-enabled=false",
        "sales.features.quotations-enabled=false",
        "sales.features.test-drives-enabled=false",
        "spring.autoconfigure.exclude=org.springframework.boot.autoconfigure.jdbc.DataSourceAutoConfiguration,org.springframework.boot.autoconfigure.orm.jpa.HibernateJpaAutoConfiguration"})
@AutoConfigureMockMvc @ActiveProfiles("dev")
class SalesFeatureGateIntegrationTest {
    @org.springframework.test.context.bean.override.mockito.MockitoBean com.mekong.sales.repository.TestDriveRepository p26Appointments;
    private static final String ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    private static final String ACTOR = "11111111-1111-4111-8111-111111111103";
    @Autowired MockMvc mvc;
    @MockitoBean com.mekong.sales.repository.RegistrationExpenseRepository registrationExpenses;
    @MockitoBean com.mekong.sales.repository.LeadActivityRepository leadActivities;
    @MockitoBean JdbcTemplate jdbc;
    @MockitoBean com.mekong.sales.repository.VinReservationRepository vinReservations;
    @MockitoBean EntityManager entityManager;
    @MockitoBean org.springframework.transaction.PlatformTransactionManager transactions;
    @MockitoBean CustomerRepository customers;
    @MockitoBean LeadRepository leads;
    @MockitoBean LeadAssignmentRepository assignments;
    @MockitoBean QuotationService quotations;
    @MockitoBean QuotationRepository quotationRepository;
    @MockitoBean PromotionRepository promotionRepository;
    @MockitoBean VinReservationService reservations;
    @MockitoBean TestDriveService testDrives;
    @MockitoBean ContractService contracts;
    @MockitoBean FinanceConfirmationService financeConfirmations;
    @MockitoBean SalesAnalyticsService analytics;
    @MockitoBean CustomerProgressService customerProgress;
    @MockitoBean SalesAnalyticsRepository salesAnalyticsRepository;
    @MockitoBean ContractRepository contractRepository;
    @MockitoBean ContractItemRepository contractItems;
    @MockitoBean BankLoanDossierRepository bankLoanDossiers;
    @MockitoBean com.mekong.sales.repository.VehicleHandoverRepository handovers;
    @MockitoBean PreDeliveryAccessoryRequestRepository preDeliveryAccessoryRequests;
    @MockitoBean com.mekong.sales.repository.CustomerTestDriveRequestRepository customerTestDriveRequests;
    @MockitoBean PreDeliveryAccessoryItemRepository preDeliveryAccessoryItems;
    @MockitoBean PreDeliveryAccessoryOperationRepository preDeliveryAccessoryOperations;
    @MockitoBean VehicleClient vehicleClient;
    @Test
    void bankLoanFeatureDisabledReturns503() throws Exception {
        String path = "/api/v1/sales/bank-loan-dossiers";
        mvc.perform(request(HttpMethod.GET, path).header("X-Dev-User-Id", ACTOR).header("X-Dev-Role", "SALES_MANAGER"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("FEATURE_REALIGNING_IN_PROGRESS"))
                .andExpect(jsonPath("$.details.reenablePhase").value("P12"));
    }

    @Test
    void allDisabledEndpointsReturn503BeforeBodyBindingOrServiceCalls() throws Exception {
        for (String[] route : new String[][] {
                {"P9a", "GET", "vin-reservations"}, {"P9a", "POST", "vin-reservations"},
                {"8.5b", "GET", "test-drives"}, {"8.5b", "GET", "test-drives/" + ID},
                {"8.5b", "POST", "test-drives"}, {"8.5b", "PATCH", "test-drives/" + ID},
                {"8.5b", "PATCH", "test-drives/" + ID + "/status"},
                {"8.5b", "PATCH", "test-drives/" + ID + "/feedback"},
                {"8.5c", "GET", "quotations"}, {"8.5c", "GET", "quotations/" + ID},
                {"8.5c", "GET", "vehicle-catalog/models"},
                {"8.5c", "GET", "vehicle-catalog/models/1/variants"},
                {"8.5c", "POST", "quotations"}, {"8.5c", "PATCH", "quotations/" + ID},
                {"8.5c", "POST", "quotations/" + ID + "/submit"},
                {"8.5c", "POST", "quotations/" + ID + "/approve"},
                {"8.5c", "POST", "quotations/" + ID + "/reject"},
                {"P8\u2032", "GET", "contracts"}, {"P8\u2032", "GET", "contracts/" + ID},
                {"P8\u2032", "POST", "contracts"}, {"P8\u2032", "PATCH", "contracts/" + ID},
                {"P13", "GET", "vehicle-handovers"}, {"P13", "GET", "vehicle-handovers/" + ID},
                {"P13", "POST", "contracts/" + ID + "/vehicle-handover"},
                {"P13", "PATCH", "vehicle-handovers/" + ID},
                {"P13", "POST", "vehicle-handovers/" + ID + "/complete"},
                {"P15", "GET", "analytics/staff-conversion"},
                {"P15", "GET", "analytics/lead-classification"}}) {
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
        verifyNoInteractions(quotations, testDrives, contracts, reservations, analytics, customerProgress, vehicleClient);
    }

    @Test
    void customerProgressDisabledReturns503ForCustomerAnd403ForManagerBeforeFlag() throws Exception {
        for (String path : new String[] {"/api/v1/sales/me/contracts", "/api/v1/sales/me/contracts/" + ID + "/progress"}) {
            mvc.perform(request(HttpMethod.GET, path)).andExpect(status().isUnauthorized());
            mvc.perform(request(HttpMethod.GET, path).header("X-Dev-User-Id", ACTOR)
                    .header("X-Dev-Role", "SALES_MANAGER")).andExpect(status().isForbidden());
            mvc.perform(request(HttpMethod.GET, path)
                    .header("X-Dev-User-Id", "11111111-1111-4111-8111-111111111201")
                    .header("X-Dev-Role", "CUSTOMER"))
                    .andExpect(status().isServiceUnavailable())
                    .andExpect(jsonPath("$.length()").value(6))
                    .andExpect(jsonPath("$.status").value(503))
                    .andExpect(jsonPath("$.code").value("FEATURE_REALIGNING_IN_PROGRESS"))
                    .andExpect(jsonPath("$.details.reenablePhase").value("P15"))
                    .andExpect(jsonPath("$.path").value(path));
        }
        verifyNoInteractions(customerProgress);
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
