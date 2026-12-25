package com.mekong.sales;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.sales.entity.Promotion;
import com.mekong.sales.entity.PromotionDiscountType;
import com.mekong.sales.entity.PromotionStatus;
import com.mekong.sales.repository.*;
import com.mekong.sales.service.QuotationService;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.Optional;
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
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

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
class PromotionHttpPrecisionIntegrationTest {
    private static final String BASE = "/api/v1/sales/promotions";
    private static final String USER = "11111111-1111-4111-8111-111111111111";
    private static final UUID ID = UUID.fromString("60000001-0000-4000-8000-000000000002");

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper sharedMapper;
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
    @MockitoBean com.mekong.sales.client.VehicleClient vehicle;

    @BeforeEach
    void setup() {
        when(promotions.existsByPromotionCode(any())).thenReturn(false);
        when(promotions.saveAndFlush(any(Promotion.class))).thenAnswer(inv -> {
            Promotion p = inv.getArgument(0);
            if (p.getId() == null) ReflectionTestUtils.setField(p, "id", ID);
            if (p.getCreatedAt() == null) ReflectionTestUtils.setField(p, "createdAt", OffsetDateTime.parse("2026-12-01T00:00:00Z"));
            return p;
        });
        when(promotions.lockById(ID)).thenAnswer(inv -> {
            Promotion p = new Promotion();
            ReflectionTestUtils.setField(p, "id", ID);
            p.setPromotionCode("PROMO-PREC");
            p.setPromotionName("Promo");
            p.setDiscountType(PromotionDiscountType.AMOUNT);
            p.setDiscountValue(new BigDecimal("1000.00"));
            p.setStartAt(OffsetDateTime.parse("2026-12-01T00:00:00Z"));
            p.setEndAt(OffsetDateTime.parse("2026-12-31T00:00:00Z"));
            p.setTerms(sharedMapper.createObjectNode().put("schema_version", 1).set("applicable_variants",
                    sharedMapper.createArrayNode().add(1)));
            p.setStatus(PromotionStatus.DRAFT);
            p.setCreatedBy(UUID.fromString(USER));
            ReflectionTestUtils.setField(p, "createdAt", OffsetDateTime.parse("2026-12-01T00:00:00Z"));
            return Optional.of(p);
        });
    }

    @Test
    void sharedObjectMapperIsUntouchedAndHttpTermsUseExactBigDecimal() throws Exception {
        assertThat(sharedMapper.getDeserializationConfig().isEnabled(DeserializationFeature.USE_BIG_DECIMAL_FOR_FLOATS))
                .isFalse();

        for (String badMax : new String[]{"1e-1000000", "1e1000000", "1.001", "10000000000000.00"}) {
            String createBody = """
                    {
                      "promotionCode": "PROMO-PREC",
                      "promotionName": "Promo",
                      "discountType": "AMOUNT",
                      "discountValue": 5000000,
                      "startAt": "2026-12-01T00:00:00Z",
                      "endAt": "2026-12-31T00:00:00Z",
                      "terms": {"schema_version": 1, "applicable_variants": [1], "max_discount": %s}
                    }
                    """.formatted(badMax);
            mvc.perform(post(BASE).contentType(MediaType.APPLICATION_JSON).content(createBody)
                    .header("X-Dev-User-Id", USER).header("X-Dev-Role", "SALES_MANAGER"))
                    .andExpect(status().isUnprocessableEntity())
                    .andExpect(jsonPath("$.code").value("PROMOTION_TERMS_INVALID"));

            String patchBody = """
                    {
                      "terms": {"schema_version": 1, "applicable_variants": [1], "max_discount": %s}
                    }
                    """.formatted(badMax);
            mvc.perform(patch(BASE + "/" + ID).contentType(MediaType.APPLICATION_JSON).content(patchBody)
                    .header("X-Dev-User-Id", USER).header("X-Dev-Role", "SALES_MANAGER"))
                    .andExpect(status().isUnprocessableEntity())
                    .andExpect(jsonPath("$.code").value("PROMOTION_TERMS_INVALID"));
        }

        for (String badToken : new String[]{"NaN", "Infinity"}) {
            String createBody = """
                    {
                      "promotionCode": "PROMO-PREC",
                      "promotionName": "Promo",
                      "discountType": "AMOUNT",
                      "discountValue": 5000000,
                      "startAt": "2026-12-01T00:00:00Z",
                      "endAt": "2026-12-31T00:00:00Z",
                      "terms": {"schema_version": 1, "applicable_variants": [1], "max_discount": %s}
                    }
                    """.formatted(badToken);
            mvc.perform(post(BASE).contentType(MediaType.APPLICATION_JSON).content(createBody)
                    .header("X-Dev-User-Id", USER).header("X-Dev-Role", "SALES_MANAGER"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").exists());
        }

        for (String okMax : new String[]{"1.000", "9999999999999.99"}) {
            String createBody = """
                    {
                      "promotionCode": "PROMO-PREC",
                      "promotionName": "Promo",
                      "discountType": "AMOUNT",
                      "discountValue": 5000000,
                      "startAt": "2026-12-01T00:00:00Z",
                      "endAt": "2026-12-31T00:00:00Z",
                      "terms": {"schema_version": 1, "applicable_variants": [1], "max_discount": %s}
                    }
                    """.formatted(okMax);
            mvc.perform(post(BASE).contentType(MediaType.APPLICATION_JSON).content(createBody)
                    .header("X-Dev-User-Id", USER).header("X-Dev-Role", "SALES_MANAGER"))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.data.status").value("DRAFT"));

            String patchBody = """
                    {
                      "terms": {"schema_version": 1, "applicable_variants": [1], "max_discount": %s}
                    }
                    """.formatted(okMax);
            mvc.perform(patch(BASE + "/" + ID).contentType(MediaType.APPLICATION_JSON).content(patchBody)
                    .header("X-Dev-User-Id", USER).header("X-Dev-Role", "SALES_MANAGER"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.status").value("DRAFT"));
        }
    }
}
