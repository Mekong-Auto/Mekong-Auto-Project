package com.mekong.sales;

import com.mekong.sales.repository.*;
import com.mekong.sales.security.CurrentActor;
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

import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {"debug=false", "sales.security.dev-auth-enabled=true",
        "sales.vehicle.dev-jdbc-enabled=false",
        "sales.features.vin-reservations-enabled=false",
        "sales.features.quotations-enabled=false",
        "sales.features.test-drives-enabled=false",
        "sales.features.contracts-enabled=false",
        "spring.autoconfigure.exclude=org.springframework.boot.autoconfigure.jdbc.DataSourceAutoConfiguration,org.springframework.boot.autoconfigure.orm.jpa.HibernateJpaAutoConfiguration"})
@AutoConfigureMockMvc @ActiveProfiles("dev")
class ContractSignFeatureSecurityTest {
    @org.springframework.test.context.bean.override.mockito.MockitoBean com.mekong.sales.repository.TestDriveRepository p26Appointments;
    private static final String ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    private static final String SIGN_PATH = "/api/v1/sales/contracts/" + ID + "/sign";

    @Autowired MockMvc mvc;
    @MockitoBean RegistrationExpenseRepository registrationExpenses;
    @MockitoBean LeadActivityRepository leadActivities;
    @MockitoBean JdbcTemplate jdbc;
    @MockitoBean VinReservationRepository vinReservations;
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
    @MockitoBean ContractWorkflowService contractWorkflows;
    @MockitoBean FinanceConfirmationService financeConfirmations;
    @MockitoBean SalesAnalyticsService analytics;
    @MockitoBean CustomerProgressService customerProgress;
    @MockitoBean SalesAnalyticsRepository salesAnalyticsRepository;
    @MockitoBean ContractRepository contractRepository;
    @MockitoBean ContractItemRepository contractItems;
    @MockitoBean BankLoanDossierRepository bankLoanDossiers;
    @MockitoBean VehicleHandoverRepository handovers;
    @MockitoBean PreDeliveryAccessoryRequestRepository preDeliveryAccessoryRequests;
    @MockitoBean com.mekong.sales.repository.CustomerTestDriveRequestRepository customerTestDriveRequests;
    @MockitoBean PreDeliveryAccessoryItemRepository preDeliveryAccessoryItems;
    @MockitoBean PreDeliveryAccessoryOperationRepository preDeliveryAccessoryOperations;

    @Test
    void whenContractsDisabledAuthAndRolesRunBeforeFeatureGate503() throws Exception {
        mvc.perform(post(SIGN_PATH))
                .andExpect(status().isUnauthorized());

        for (String role : CurrentActor.ALLOWED_ROLES) {
            boolean allowed = role.equals("CAR_SALES_STAFF") || role.equals("SALES_MANAGER");
            if (!allowed) {
                mvc.perform(post(SIGN_PATH)
                                .header("X-Dev-User-Id", ID)
                                .header("X-Dev-Role", role))
                        .andExpect(status().isForbidden());
            } else {
                mvc.perform(post(SIGN_PATH)
                                .header("X-Dev-User-Id", ID)
                                .header("X-Dev-Role", role))
                        .andExpect(status().isServiceUnavailable())
                        .andExpect(jsonPath("$.length()").value(6))
                        .andExpect(jsonPath("$.status").value(503))
                        .andExpect(jsonPath("$.code").value("FEATURE_REALIGNING_IN_PROGRESS"))
                        .andExpect(jsonPath("$.details.reenablePhase").value("P8\u2032"))
                        .andExpect(jsonPath("$.message").isString())
                        .andExpect(jsonPath("$.timestamp").isString())
                        .andExpect(jsonPath("$.path").value(SIGN_PATH));
            }
        }
        verifyNoInteractions(contracts);
    }
}
