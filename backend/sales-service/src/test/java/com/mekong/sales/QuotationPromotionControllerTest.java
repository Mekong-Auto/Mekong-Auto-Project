package com.mekong.sales;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.sales.dto.response.QuotationResponse;
import com.mekong.sales.entity.QuotationApprovalStatus;
import com.mekong.sales.repository.*;
import com.mekong.sales.service.PromotionService;
import com.mekong.sales.service.QuotationService;
import java.math.BigDecimal;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "debug=false",
        "sales.security.dev-auth-enabled=true",
        "sales.vehicle.dev-jdbc-enabled=false",
        "sales.features.promotions-enabled=true",
        "sales.features.quotations-enabled=true",
        "spring.autoconfigure.exclude=org.springframework.boot.autoconfigure.jdbc.DataSourceAutoConfiguration,org.springframework.boot.autoconfigure.orm.jpa.HibernateJpaAutoConfiguration"
})
@AutoConfigureMockMvc
@ActiveProfiles("dev")
class QuotationPromotionControllerTest {
    private static final String USER = "11111111-1111-4111-8111-111111111111";
    private static final UUID QID = UUID.fromString("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
    private static final UUID PID = UUID.fromString("60000001-0000-4000-8000-000000000001");

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;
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

    @BeforeEach
    void setup() {
        BigDecimal base = new BigDecimal("100.00"), zero = new BigDecimal("0.00");
        var res = new QuotationResponse(QID, QID, UUID.fromString(USER), 1, base, zero, zero, zero, base,
                false, QuotationApprovalStatus.DRAFT, null, null, "BG-2026-0202", 1, zero, null, null, null, null,
                PID, "PROMO-1", zero, null, null, null);
        when(quotationService.applyPromotion(eq(QID), eq(PID))).thenReturn(res);
        when(quotationService.removePromotion(eq(QID))).thenReturn(res);
    }

    @Test
    void applyAndRemoveRequireStaffOrManager() throws Exception {
        String body = "{\"promotionId\":\"" + PID + "\"}";
        mvc.perform(post("/api/v1/sales/quotations/" + QID + "/apply-promotion")
                .contentType(MediaType.APPLICATION_JSON).content(body)
                .header("X-Dev-User-Id", USER).header("X-Dev-Role", "GENERAL_MANAGER"))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/v1/sales/quotations/" + QID + "/apply-promotion")
                .contentType(MediaType.APPLICATION_JSON).content(body)
                .header("X-Dev-User-Id", USER).header("X-Dev-Role", "CAR_SALES_STAFF"))
                .andExpect(status().isOk());
        mvc.perform(post("/api/v1/sales/quotations/" + QID + "/remove-promotion")
                .header("X-Dev-User-Id", USER).header("X-Dev-Role", "CAR_SALES_STAFF"))
                .andExpect(status().isOk());
    }
}
