package com.mekong.sales;

import com.fasterxml.jackson.core.JsonGenerator;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.sales.dto.response.*;
import com.mekong.sales.entity.*;
import com.mekong.sales.exception.QuotationException;
import com.mekong.sales.repository.*;
import com.mekong.sales.service.QuotationService;
import java.math.BigDecimal;
import java.util.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.any;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties={"debug=false","sales.security.dev-auth-enabled=true",
        "sales.vehicle.dev-jdbc-enabled=false",
        "sales.features.vin-reservations-enabled=false",
        "sales.features.quotations-enabled=true",
        "sales.features.test-drives-enabled=false",
        "spring.autoconfigure.exclude=org.springframework.boot.autoconfigure.jdbc.DataSourceAutoConfiguration,org.springframework.boot.autoconfigure.orm.jpa.HibernateJpaAutoConfiguration"})
@AutoConfigureMockMvc @ActiveProfiles("dev")
class QuotationControllerIntegrationTest {
    private static final String BASE="/api/v1/sales/quotations", USER="11111111-1111-4111-8111-111111111111";
    private static final UUID ID=UUID.fromString("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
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
    @MockitoBean PromotionRepository promotions;
    @MockitoBean com.mekong.sales.service.PromotionService promotionService;
    @MockitoBean QuotationRepository quotations;
    @MockitoBean QuotationService service;
    @MockitoBean com.mekong.sales.client.VehicleClient vehicle;
    private final String create="{\"leadId\":\""+ID+"\",\"variantId\":1,\"basePrice\":100}";
    @BeforeEach void setup() {
        BigDecimal max=new BigDecimal("9999999999999.99"),zero=new BigDecimal("0.00");
        var response=new QuotationResponse(ID,ID,UUID.fromString(USER),1,max,zero,zero,zero,max,false,QuotationApprovalStatus.DRAFT,null,null,"BG-2026-0202",1,zero,null,null,null,null,null,null,null,null,null,null);
        when(service.create(any())).thenReturn(response);when(service.get(any())).thenReturn(response);when(service.patch(any(),any())).thenReturn(response);
        when(service.submit(any())).thenReturn(response);when(service.approve(any())).thenReturn(response);when(service.reject(any(),any())).thenReturn(response);
        when(service.list(any())).thenReturn(new ApiResponse<>(List.of(response),null,new PaginationMeta(1,20,1,1)));
    }
    private org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder auth(org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder request,String role) {
        return request.header("X-Dev-Role",role).header("X-Dev-User-Id",USER);
    }
    @Test void sixRoleMatrixAndAnonymousAcrossFourEndpoints() throws Exception {
        for(String role:com.mekong.sales.security.CurrentActor.ALLOWED_ROLES) {
            boolean read=List.of("CAR_SALES_STAFF","SALES_MANAGER","GENERAL_MANAGER").contains(role);
            boolean write=List.of("CAR_SALES_STAFF","SALES_MANAGER").contains(role);
            mvc.perform(auth(post(BASE),role).contentType("application/json").content(create)).andExpect(status().is(write?201:403));
            mvc.perform(auth(get(BASE),role)).andExpect(status().is(read?200:403));
            mvc.perform(auth(get(BASE+"/"+ID),role)).andExpect(status().is(read?200:403));
            mvc.perform(auth(patch(BASE+"/"+ID),role).contentType("application/json").content("{}")).andExpect(status().is(write?200:403));
        }
        for(var request:List.of(post(BASE).contentType("application/json").content(create),get(BASE),get(BASE+"/"+ID),patch(BASE+"/"+ID).contentType("application/json").content("{}"))) {
            mvc.perform(request).andExpect(status().isUnauthorized());
        }
    }
    @Test void responseMoneyIsScaleTwoPlainNumericAtMaximum() throws Exception {
        assertThat(mapper.getFactory().isEnabled(JsonGenerator.Feature.WRITE_BIGDECIMAL_AS_PLAIN)).isTrue();
        var response=mvc.perform(auth(get(BASE+"/"+ID),"CAR_SALES_STAFF")).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(response).contains("\"basePrice\":9999999999999.99","\"totalAmount\":9999999999999.99","\"discountAmount\":0.00")
                .doesNotContain("E+","E-");
        assertThat(mapper.writer().writeValueAsString(new BigDecimal("1E2"))).isEqualTo("100");
    }
    @Test void requestQuoteChangesIsManagerOnlyAndRequiresNote() throws Exception {
        String path = BASE + "/" + ID + "/request-changes";
        for (String role : com.mekong.sales.security.CurrentActor.ALLOWED_ROLES) {
            mvc.perform(auth(post(path), role).contentType("application/json").content("{\"reason\":\"  Kiểm tra phí  \"}"))
                    .andExpect(status().is(role.equals("SALES_MANAGER") ? 200 : 403));
        }
        mvc.perform(auth(post(path), "SALES_MANAGER").contentType("application/json").content("{\"reason\":\"   \"}"))
                .andExpect(status().isBadRequest());
        verify(service).requestChanges(ID, "Kiểm tra phí");
    }
    @Test void validationRejectsNullForbiddenScaleAndQueryAndOwnerFilter() throws Exception {
        for(String field:List.of("salesStaffId","totalAmount","requiresManagerApproval","approvalStatus","versionNo","quotationCode")) {
            mvc.perform(auth(post(BASE),"CAR_SALES_STAFF").contentType("application/json").content(create.substring(0,create.length()-1)+",\""+field+"\":null}"))
                    .andExpect(status().isBadRequest());
        }
        for(String value:List.of("0","-1","1.001","10000000000000")) {
            mvc.perform(auth(post(BASE),"CAR_SALES_STAFF").contentType("application/json").content(create.replace(":100}",":"+value+"}")))
                    .andExpect(status().isBadRequest());
        }
        for(String field:List.of("variantId","basePrice","discountAmount","registrationFeeEstimated","insuranceEstimated","accessoriesAmount")) {
            mvc.perform(auth(patch(BASE+"/"+ID),"CAR_SALES_STAFF").contentType("application/json").content("{\""+field+"\":null}"))
                    .andExpect(status().isBadRequest());
        }
        for(String query:List.of("leadId=bad","approvalStatus=BAD","variantId=0","variantId=abc","requiresManagerApproval=yes","requiresManagerApproval=","sort=createdAt,invalid","pageSize=101")) {
            mvc.perform(auth(get(BASE+"?"+query),"SALES_MANAGER")).andExpect(status().isBadRequest());
        }
        mvc.perform(auth(get(BASE+"?salesStaffId=bad"),"CAR_SALES_STAFF")).andExpect(status().isForbidden());
    }
    @Test void domainErrorsHaveSixFieldsAndNoFinancialValues() throws Exception {
        for(var error:List.of(new QuotationException(404,"QUOTATION_NOT_FOUND"),new QuotationException(422,"QUOTATION_NOT_EDITABLE"),new QuotationException(422,"QUOTATION_AMOUNT_OUT_OF_RANGE"))) {
            doThrow(error).when(service).patch(any(),any());
            var result=mvc.perform(auth(patch(BASE+"/"+ID),"CAR_SALES_STAFF").contentType("application/json").content("{}"))
                    .andExpect(status().is(error.getStatus())).andExpect(jsonPath("$.code").value(error.getCode())).andReturn();
            assertThat(mapper.readTree(result.getResponse().getContentAsString()).size()).isEqualTo(6);
            assertThat(result.getResponse().getContentAsString()).doesNotContain("9999999999999.99","constraint","SQL");
        }
    }
    @Test void sixRolesAcrossThreeActionsAndPostCreateStillWorks() throws Exception {
        for(String role:com.mekong.sales.security.CurrentActor.ALLOWED_ROLES) {
            boolean submit=List.of("CAR_SALES_STAFF","SALES_MANAGER").contains(role);boolean decide="SALES_MANAGER".equals(role);
            mvc.perform(auth(post(BASE+"/"+ID+"/submit"),role)).andExpect(status().is(submit?200:403));
            mvc.perform(auth(post(BASE+"/"+ID+"/approve"),role).contentType("application/json").content("{}"))
                    .andExpect(status().is(decide?200:403));
            mvc.perform(auth(post(BASE+"/"+ID+"/reject"),role).contentType("application/json").content("{\"reason\":\"TEST-P7\"}"))
                    .andExpect(status().is(decide?200:403));
        }
        for(String action:List.of("submit","approve","reject")) {
            mvc.perform(post(BASE+"/"+ID+"/"+action).contentType("application/json").content("{}"))
                    .andExpect(status().isUnauthorized());
        }
        mvc.perform(auth(post(BASE),"SALES_MANAGER").contentType("application/json").content(create)).andExpect(status().isCreated());
    }
    @Test void vehicleFailureThroughRealServiceReturnsSafe503BeforeWriteTransaction() throws Exception {
        var actor = mock(com.mekong.sales.security.CurrentActorProvider.class);
        when(actor.current()).thenReturn(new com.mekong.sales.security.CurrentActor(UUID.fromString(USER), Set.of("CAR_SALES_STAFF")));
        var lead = new Lead();
        lead.setStatus(LeadStatus.NEW);
        lead.setAssignedSalesStaffId(UUID.fromString(USER));
        when(leads.findByLeadIdAndAssignedSalesStaffId(ID, UUID.fromString(USER))).thenReturn(Optional.of(lead));
        @SuppressWarnings("unchecked")
        org.springframework.beans.factory.ObjectProvider<com.mekong.sales.client.VehicleClient> provider =
                mock(org.springframework.beans.factory.ObjectProvider.class);
        when(provider.getIfAvailable()).thenReturn(vehicle);
        var failure = new QuotationException(503, "VEHICLE_SERVICE_UNAVAILABLE");
        failure.initCause(new java.sql.SQLException("jdbc:private SELECT secret password=secret"));
        when(vehicle.findVariantById(1)).thenThrow(failure);
        var codes = mock(com.mekong.sales.service.QuotationCodeGenerator.class);
        var actual = new QuotationService(quotations, leads, actor, new com.mekong.sales.mapper.QuotationMapper(),
                new com.mekong.sales.service.QuotationPricingPolicy(new com.mekong.sales.config.QuotationProperties(BigDecimal.ZERO)),
                java.time.Clock.systemUTC(), entityManager, provider, codes, transactionManager,
                promotions, new com.mekong.sales.service.PromotionEligibilityPolicy(),
                new com.mekong.sales.service.PromotionPricingPolicy(), mapper);
        when(service.create(any())).thenAnswer(call -> actual.create(call.getArgument(0)));
        var response = mvc.perform(auth(post(BASE), "CAR_SALES_STAFF").contentType("application/json").content(create))
                .andExpect(status().isServiceUnavailable()).andExpect(jsonPath("$.code").value("VEHICLE_SERVICE_UNAVAILABLE"))
                .andReturn().getResponse().getContentAsString();
        assertThat(mapper.readTree(response).size()).isEqualTo(6);
        assertThat(response).doesNotContain("jdbc:", "SELECT", "secret", "password");
        verifyNoInteractions(quotations, transactionManager, codes, entityManager);
        verify(leads, never()).lockByIdAndOwner(any(), any());
    }

    @Test void actionDtosRejectUnknownBlankAndOversizeInput() throws Exception {
        mvc.perform(auth(post(BASE+"/"+ID+"/submit"),"CAR_SALES_STAFF").contentType("application/json").content("{\"extra\":true}"))
                .andExpect(status().isBadRequest());
        for(String body:List.of("{}","{\"reason\":\" \"}","{\"reason\":null}","{\"reason\":\""+"x".repeat(501)+"\"}","{\"reason\":\"ok\",\"extra\":true}")) {
            mvc.perform(auth(post(BASE+"/"+ID+"/reject"),"SALES_MANAGER").contentType("application/json").content(body))
                    .andExpect(status().isBadRequest());
        }
        for(String body:List.of("{\"note\":\"short\"}","{\"extra\":true}")) {
            mvc.perform(auth(post(BASE+"/"+ID+"/approve"),"SALES_MANAGER").contentType("application/json").content(body))
                    .andExpect(status().isBadRequest());
        }
        mvc.perform(auth(get(BASE+"?approvalStatus=PENDING&sort=createdAt,desc"),"SALES_MANAGER")).andExpect(status().isOk());
    }
}
