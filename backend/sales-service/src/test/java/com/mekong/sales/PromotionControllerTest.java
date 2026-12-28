package com.mekong.sales;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.sales.dto.response.PromotionResponse;
import com.mekong.sales.entity.PromotionDiscountType;
import com.mekong.sales.entity.PromotionStatus;
import com.mekong.sales.repository.*;
import com.mekong.sales.service.PromotionService;
import com.mekong.sales.service.QuotationService;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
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
import static org.mockito.ArgumentMatchers.any;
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
class PromotionControllerTest {
    private static final String BASE = "/api/v1/sales/promotions";
    private static final String USER = "11111111-1111-4111-8111-111111111111";
    private static final UUID ID = UUID.fromString("60000001-0000-4000-8000-000000000001");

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
    @MockitoBean PromotionService service;
    @MockitoBean com.mekong.sales.client.VehicleClient vehicle;

    @BeforeEach
    void setup() {
        var terms = mapper.createObjectNode();
        terms.put("schema_version", 1);
        terms.putArray("applicable_variants").add(1);
        var res = new PromotionResponse(ID, "PROMO-1", "Promo", null, PromotionDiscountType.AMOUNT,
                new BigDecimal("5000000.00"), OffsetDateTime.parse("2026-12-01T00:00:00Z"),
                OffsetDateTime.parse("2026-12-31T00:00:00Z"), terms, PromotionStatus.DRAFT, UUID.fromString(USER), null);
        when(service.create(any())).thenReturn(res);
        when(service.get(ID)).thenReturn(res);
        when(service.activate(ID)).thenReturn(res);
        when(service.pause(ID)).thenReturn(res);
    }

    @Test
    void onlySalesManagerCanCreateActivateOrPause() throws Exception {
        String body = """
                {
                  "promotionCode": "PROMO-1",
                  "promotionName": "Promo",
                  "discountType": "AMOUNT",
                  "discountValue": 5000000,
                  "startAt": "2026-12-01T00:00:00Z",
                  "endAt": "2026-12-31T00:00:00Z",
                  "terms": {"schema_version": 1, "applicable_variants": [1]}
                }
                """;
        mvc.perform(post(BASE).contentType(MediaType.APPLICATION_JSON).content(body)
                .header("X-Dev-User-Id", USER).header("X-Dev-Role", "CAR_SALES_STAFF"))
                .andExpect(status().isForbidden());
        mvc.perform(post(BASE).contentType(MediaType.APPLICATION_JSON).content(body)
                .header("X-Dev-User-Id", USER).header("X-Dev-Role", "GENERAL_MANAGER"))
                .andExpect(status().isForbidden());
        mvc.perform(post(BASE).contentType(MediaType.APPLICATION_JSON).content(body)
                .header("X-Dev-User-Id", USER).header("X-Dev-Role", "SALES_MANAGER"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.status").value("DRAFT"));
    }

    @Test
    void generalManagerAndStaffCanRead() throws Exception {
        mvc.perform(get(BASE + "/" + ID)
                .header("X-Dev-User-Id", USER).header("X-Dev-Role", "GENERAL_MANAGER"))
                .andExpect(status().isOk());
        mvc.perform(get(BASE + "/" + ID)
                .header("X-Dev-User-Id", USER).header("X-Dev-Role", "CAR_SALES_STAFF"))
                .andExpect(status().isOk());
        mvc.perform(get(BASE + "/" + ID)
                .header("X-Dev-User-Id", USER).header("X-Dev-Role", "FINANCE_CASHIER"))
                .andExpect(status().isForbidden());
    }

    @Test
    void createAndPatchEnforceDescriptionMaxLength4000AndPatchNullClears() throws Exception {
        String okDesc = "a".repeat(4000);
        String tooLongDesc = "a".repeat(4001);
        String createOk = """
                {
                  "promotionCode": "PROMO-4000",
                  "promotionName": "Promo",
                  "description": "%s",
                  "discountType": "AMOUNT",
                  "discountValue": 5000000,
                  "startAt": "2026-12-01T00:00:00Z",
                  "endAt": "2026-12-31T00:00:00Z",
                  "terms": {"schema_version": 1, "applicable_variants": [1]}
                }
                """.formatted(okDesc);
        String createTooLong = createOk.replace(okDesc, tooLongDesc);

        mvc.perform(post(BASE).contentType(MediaType.APPLICATION_JSON).content(createOk)
                .header("X-Dev-User-Id", USER).header("X-Dev-Role", "SALES_MANAGER"))
                .andExpect(status().isCreated());
        mvc.perform(post(BASE).contentType(MediaType.APPLICATION_JSON).content(createTooLong)
                .header("X-Dev-User-Id", USER).header("X-Dev-Role", "SALES_MANAGER"))
                .andExpect(status().isBadRequest());
        verify(service, times(1)).create(any());

        when(service.patch(eq(ID), any())).thenAnswer(inv -> {
            var res = service.get(ID);
            return res;
        });
        mvc.perform(patch(BASE + "/" + ID).contentType(MediaType.APPLICATION_JSON)
                .content("{\"description\":\"" + okDesc + "\"}")
                .header("X-Dev-User-Id", USER).header("X-Dev-Role", "SALES_MANAGER"))
                .andExpect(status().isOk());
        mvc.perform(patch(BASE + "/" + ID).contentType(MediaType.APPLICATION_JSON)
                .content("{\"description\":\"" + tooLongDesc + "\"}")
                .header("X-Dev-User-Id", USER).header("X-Dev-Role", "SALES_MANAGER"))
                .andExpect(status().isBadRequest());
        mvc.perform(patch(BASE + "/" + ID).contentType(MediaType.APPLICATION_JSON)
                .content("{\"description\":null}")
                .header("X-Dev-User-Id", USER).header("X-Dev-Role", "SALES_MANAGER"))
                .andExpect(status().isOk());

        var captor = org.mockito.ArgumentCaptor.forClass(com.mekong.sales.dto.request.PatchPromotionRequest.class);
        verify(service, times(2)).patch(eq(ID), captor.capture());
        var patchCalls = captor.getAllValues();
        org.assertj.core.api.Assertions.assertThat(patchCalls.get(0).getDescription()).hasSize(4000);
        org.assertj.core.api.Assertions.assertThat(patchCalls.get(1).hasField("description")).isTrue();
        org.assertj.core.api.Assertions.assertThat(patchCalls.get(1).getDescription()).isNull();
    }

    @Test
    void createAndPatchRejectExtremeExponentDiscountValuesAs400WithoutOom() throws Exception {
        for (String badVal : new String[]{"1e1000000", "-1e1000000", "1e-1000000", "1.001"}) {
            String createBody = """
                    {
                      "promotionCode": "PROMO-EXP",
                      "promotionName": "Promo",
                      "discountType": "AMOUNT",
                      "discountValue": %s,
                      "startAt": "2026-12-01T00:00:00Z",
                      "endAt": "2026-12-31T00:00:00Z",
                      "terms": {"schema_version": 1, "applicable_variants": [1]}
                    }
                    """.formatted(badVal);
            mvc.perform(post(BASE).contentType(MediaType.APPLICATION_JSON).content(createBody)
                    .header("X-Dev-User-Id", USER).header("X-Dev-Role", "SALES_MANAGER"))
                    .andExpect(status().isBadRequest());
            mvc.perform(patch(BASE + "/" + ID).contentType(MediaType.APPLICATION_JSON)
                    .content("{\"discountValue\":" + badVal + "}")
                    .header("X-Dev-User-Id", USER).header("X-Dev-Role", "SALES_MANAGER"))
                    .andExpect(status().isBadRequest());
        }
        verify(service, never()).create(any());
        verify(service, never()).patch(any(), any());
    }

    @Test
    void createAndPatchDeserializeTermsNumbersAsDecimalNodeWithoutAlteringSharedMapper() throws Exception {
        String createBody = """
                {
                  "promotionCode": "PROMO-DEC",
                  "promotionName": "Promo",
                  "discountType": "AMOUNT",
                  "discountValue": 5000000,
                  "startAt": "2026-12-01T00:00:00Z",
                  "endAt": "2026-12-31T00:00:00Z",
                  "terms": {"schema_version": 1, "applicable_variants": [1], "max_discount": 1e-1000000}
                }
                """;
        mvc.perform(post(BASE).contentType(MediaType.APPLICATION_JSON).content(createBody)
                .header("X-Dev-User-Id", USER).header("X-Dev-Role", "SALES_MANAGER"))
                .andExpect(status().isCreated());
        var createCaptor = org.mockito.ArgumentCaptor.forClass(com.mekong.sales.dto.request.CreatePromotionRequest.class);
        verify(service).create(createCaptor.capture());
        var createMaxNode = createCaptor.getValue().getTerms().get("max_discount");
        org.assertj.core.api.Assertions.assertThat(createMaxNode.isBigDecimal()).isTrue();
        org.assertj.core.api.Assertions.assertThat(createMaxNode.decimalValue()).isEqualByComparingTo("1e-1000000");

        var res = service.get(ID);
        when(service.patch(eq(ID), any())).thenReturn(res);
        mvc.perform(patch(BASE + "/" + ID).contentType(MediaType.APPLICATION_JSON)
                .content("{\"terms\":{\"schema_version\":1,\"applicable_variants\":[1],\"max_discount\":1e-1000000}}")
                .header("X-Dev-User-Id", USER).header("X-Dev-Role", "SALES_MANAGER"))
                .andExpect(status().isOk());
        var patchCaptor = org.mockito.ArgumentCaptor.forClass(com.mekong.sales.dto.request.PatchPromotionRequest.class);
        verify(service).patch(eq(ID), patchCaptor.capture());
        var patchMaxNode = patchCaptor.getValue().getTerms().get("max_discount");
        org.assertj.core.api.Assertions.assertThat(patchMaxNode.isBigDecimal()).isTrue();
        org.assertj.core.api.Assertions.assertThat(patchMaxNode.decimalValue()).isEqualByComparingTo("1e-1000000");
    }
}
