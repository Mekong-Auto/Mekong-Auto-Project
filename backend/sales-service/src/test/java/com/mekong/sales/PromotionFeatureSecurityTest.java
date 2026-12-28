package com.mekong.sales;

import com.mekong.sales.repository.*;
import com.mekong.sales.service.PromotionService;
import com.mekong.sales.service.QuotationService;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "debug=false",
        "sales.security.dev-auth-enabled=true",
        "sales.vehicle.dev-jdbc-enabled=false",
        "sales.features.promotions-enabled=false",
        "sales.features.quotations-enabled=true",
        "spring.autoconfigure.exclude=org.springframework.boot.autoconfigure.jdbc.DataSourceAutoConfiguration,org.springframework.boot.autoconfigure.orm.jpa.HibernateJpaAutoConfiguration"
})
@AutoConfigureMockMvc
@ActiveProfiles("dev")
class PromotionFeatureSecurityTest {
    private static final String USER = "11111111-1111-4111-8111-111111111111";
    private static final UUID ID = UUID.fromString("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");

    @Autowired MockMvc mvc;
    @MockitoBean RegistrationExpenseRepository registrationExpenses;
    @MockitoBean BankLoanDossierRepository bankLoanDossiers;
    @MockitoBean VehicleHandoverRepository handovers;
    @MockitoBean PreDeliveryAccessoryRequestRepository preDeliveryAccessoryRequests;
    @MockitoBean com.mekong.sales.repository.CustomerTestDriveRequestRepository customerTestDriveRequests;
    @MockitoBean PreDeliveryAccessoryItemRepository preDeliveryAccessoryItems;
    @MockitoBean PreDeliveryAccessoryOperationRepository preDeliveryAccessoryOperations;
    @MockitoBean LeadActivityRepository leadActivities;
    @MockitoBean JdbcTemplate jdbc;
    @MockitoBean VinReservationRepository vinReservations;
    @MockitoBean jakarta.persistence.EntityManager entityManager;
    @MockitoBean ContractRepository contracts;
    @MockitoBean ContractItemRepository contractItems;
    @MockitoBean org.springframework.transaction.PlatformTransactionManager transactionManager;
    @MockitoBean CustomerRepository customers;
    @MockitoBean LeadRepository leads;
    @MockitoBean LeadAssignmentRepository assignments;
    @MockitoBean TestDriveRepository appointments;
    @MockitoBean TestDriveLockRepository locks;
    @MockitoBean QuotationRepository quotations;
    @MockitoBean PromotionRepository promotions;
    @MockitoBean QuotationService quotationService;
    @MockitoBean PromotionService promotionService;
    @MockitoBean com.mekong.sales.client.VehicleClient vehicle;

    @Test
    void securityRunsBeforeFeatureGate() throws Exception {
        mvc.perform(get("/api/v1/sales/promotions"))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/sales/promotions").contentType(MediaType.APPLICATION_JSON).content("{}")
                .header("X-Dev-User-Id", USER).header("X-Dev-Role", "CAR_SALES_STAFF"))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/sales/promotions")
                .header("X-Dev-User-Id", USER).header("X-Dev-Role", "CAR_SALES_STAFF"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("FEATURE_REALIGNING_IN_PROGRESS"));
        mvc.perform(post("/api/v1/sales/quotations/" + ID + "/apply-promotion")
                .contentType(MediaType.APPLICATION_JSON).content("{\"promotionId\":\"" + ID + "\"}")
                .header("X-Dev-User-Id", USER).header("X-Dev-Role", "CAR_SALES_STAFF"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("FEATURE_REALIGNING_IN_PROGRESS"));
        mvc.perform(post("/api/v1/sales/quotations/" + ID + "/remove-promotion")
                .header("X-Dev-User-Id", USER).header("X-Dev-Role", "CAR_SALES_STAFF"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("FEATURE_REALIGNING_IN_PROGRESS"));
    }
}
