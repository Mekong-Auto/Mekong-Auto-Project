package com.mekong.sales;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.sales.entity.*;
import com.mekong.sales.repository.*;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.domain.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {"debug=false", "sales.security.dev-auth-enabled=true",
        "sales.vehicle.dev-jdbc-enabled=false",
        "sales.features.vin-reservations-enabled=false",
        "sales.features.quotations-enabled=false",
        "sales.features.test-drives-enabled=false",
        "spring.autoconfigure.exclude=org.springframework.boot.autoconfigure.jdbc.DataSourceAutoConfiguration,org.springframework.boot.autoconfigure.orm.jpa.HibernateJpaAutoConfiguration"})
@AutoConfigureMockMvc @ActiveProfiles("dev")
class LeadControllerIntegrationTest {
    private static final UUID A = UUID.fromString("11111111-1111-4111-8111-111111111104");
    private static final UUID B = UUID.fromString("11111111-1111-4111-8111-111111111105");
    private static final UUID ID = UUID.fromString("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
    private static final UUID CUSTOMER = UUID.fromString("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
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
    @MockitoBean com.mekong.sales.repository.PromotionRepository promotions;
    @MockitoBean org.springframework.transaction.PlatformTransactionManager transactionManager;
    @MockitoBean CustomerRepository customers;
    @MockitoBean LeadRepository leads;
    @MockitoBean TestDriveRepository testDrives;
    @MockitoBean TestDriveLockRepository testDriveLocks;
    @MockitoBean QuotationRepository quotations;
    @MockitoBean Clock clock;
    @MockitoBean com.mekong.sales.client.LeadScoringClient leadScoring;
    private static final Clock FIXED_CLOCK = Clock.fixed(Instant.parse("2026-11-29T14:00:00Z"), ZoneOffset.UTC);
    private final Map<UUID, Lead> savedLeads = new ConcurrentHashMap<>();
    private Lead lead;
    @BeforeEach void setup() {
        savedLeads.clear();
        lead = new Lead(); lead.setStatus(LeadStatus.NEW); lead.setAssignedSalesStaffId(A);
        lead.setLeadCode("LEAD-2026-0001");
        lead.setCustomerId(CUSTOMER); lead.setSource(LeadSource.WEB_PORTAL); lead.setInterestedModelId(1);
        org.springframework.test.util.ReflectionTestUtils.setField(lead, "leadId", ID);
        org.springframework.test.util.ReflectionTestUtils.setField(lead, "updatedAt", OffsetDateTime.parse("2026-01-01T00:00:00Z"));
        savedLeads.put(ID, lead);
        var customer = new Customer(); customer.setFullName("TEST-P3 Customer"); customer.setPhone("0999300001");
        org.springframework.test.util.ReflectionTestUtils.setField(customer, "customerId", CUSTOMER);
        when(customers.findById(CUSTOMER)).thenReturn(Optional.of(customer));
        when(customers.findByIdAndAssignedStaff(CUSTOMER, A)).thenReturn(Optional.of(customer));
        when(customers.existsAssignedLead(CUSTOMER, A)).thenReturn(true);
        when(leadAssignments.nextAssignedAt(ID)).thenReturn(FIXED_CLOCK.instant());
        when(leads.findByLeadIdAndAssignedSalesStaffId(any(UUID.class), any(UUID.class)))
                .thenAnswer(i -> Optional.ofNullable(savedLeads.get(i.getArgument(0)))
                        .filter(l -> i.getArgument(1).equals(l.getAssignedSalesStaffId())));
        when(leads.findById(any(UUID.class)))
                .thenAnswer(i -> Optional.ofNullable(savedLeads.get(i.getArgument(0))));
        when(leads.lockByIdAndOwner(any(UUID.class), any(UUID.class)))
                .thenAnswer(i -> Optional.ofNullable(savedLeads.get(i.getArgument(0)))
                        .filter(l -> i.getArgument(1).equals(l.getAssignedSalesStaffId())));
        when(leads.lockById(any(UUID.class)))
                .thenAnswer(i -> Optional.ofNullable(savedLeads.get(i.getArgument(0))));
        when(leads.saveAndFlush(any())).thenAnswer(i -> {
            Lead entity = i.getArgument(0);
            if (entity.getLeadId() == null) {
                org.springframework.test.util.ReflectionTestUtils.setField(entity, "leadId", UUID.randomUUID());
            }
            savedLeads.put(entity.getLeadId(), entity);
            return entity;
        });
        when(leads.findAll(org.mockito.ArgumentMatchers.<org.springframework.data.jpa.domain.Specification<Lead>>any(), any(Pageable.class)))
                .thenAnswer(i -> new PageImpl<Lead>(List.of(), i.getArgument(1), 0));
        jakarta.persistence.Query lockQuery = mock(jakarta.persistence.Query.class);
        when(entityManager.createNativeQuery("SELECT pg_advisory_xact_lock(:key)")).thenReturn(lockQuery);
        when(lockQuery.setParameter(eq("key"), anyLong())).thenReturn(lockQuery);
        when(lockQuery.getSingleResult()).thenReturn(null);
        when(leads.maxLeadCodeSuffix(anyString())).thenReturn(1000);
        when(leads.existsByLeadCode(anyString())).thenReturn(false);
        when(clock.instant()).thenReturn(FIXED_CLOCK.instant());
        when(clock.getZone()).thenReturn(FIXED_CLOCK.getZone());
        when(clock.withZone(any())).thenAnswer(i -> FIXED_CLOCK.withZone(i.getArgument(0)));
        when(leadScoring.scoreNew(any(), any(), any(), any()))
                .thenReturn(com.mekong.sales.client.LeadScoringResult.unscored(
                        com.mekong.sales.client.LeadScoringResult.Status.DISABLED));
    }
    private MockHttpServletRequestBuilder auth(MockHttpServletRequestBuilder request, String role, UUID user) {
        return request.header("X-Dev-User-Id", user.toString()).header("X-Dev-Role", role);
    }
    private String createBody(String role) {
        return "{\"customerId\":\"" + CUSTOMER + "\",\"interestedModelId\":1,\"source\":\"EVENT\""
                + (role.equals("SALES_MANAGER") ? ",\"assignedSalesStaffId\":\"" + B + "\"" : "") + "}";
    }
    private String conversionBody() {
        return "{\"customerId\":\"" + CUSTOMER + "\",\"createNew\":false}";
    }
    @Test void sixRoleMatrixAcrossFiveEndpointsAndAnonymous() throws Exception {
        for (String role : com.mekong.sales.security.CurrentActor.ALLOWED_ROLES) {
            boolean read = List.of("CAR_SALES_STAFF", "SALES_MANAGER", "GENERAL_MANAGER").contains(role);
            boolean write = List.of("CAR_SALES_STAFF", "SALES_MANAGER").contains(role);
            lead.setStatus(LeadStatus.NEW);
            mvc.perform(auth(post("/api/v1/sales/leads"), role, A).contentType("application/json").content(createBody(role)))
                    .andExpect(status().is(write ? 201 : 403));
            mvc.perform(auth(get("/api/v1/sales/leads"), role, A)).andExpect(status().is(read ? 200 : 403));
            mvc.perform(auth(get("/api/v1/sales/leads/" + ID), role, A)).andExpect(status().is(read ? 200 : 403));
            mvc.perform(auth(patch("/api/v1/sales/leads/" + ID), role, A).contentType("application/json").content("{}"))
                    .andExpect(status().is(write ? 200 : 403));
            mvc.perform(auth(patch("/api/v1/sales/leads/" + ID + "/status"), role, A)
                    .contentType("application/json").content("{\"status\":\"CONTACTED\"}"))
                    .andExpect(status().is(write ? 200 : 403));
        }
        for (MockHttpServletRequestBuilder request : List.of(get("/api/v1/sales/leads"), get("/api/v1/sales/leads/"+ID),
                post("/api/v1/sales/leads").contentType("application/json").content(createBody("CAR_SALES_STAFF")),
                patch("/api/v1/sales/leads/"+ID).contentType("application/json").content("{}"),
                patch("/api/v1/sales/leads/"+ID+"/status").contentType("application/json").content("{\"status\":\"CONTACTED\"}"))) {
            mvc.perform(request).andExpect(status().isUnauthorized());
        }
    }
    @Test void ownershipAndOwnerFilterAndCustomerNotFound() throws Exception {
        for (var request : List.of(get("/api/v1/sales/leads/"+ID), patch("/api/v1/sales/leads/"+ID).contentType("application/json").content("{}"),
                patch("/api/v1/sales/leads/"+ID+"/status").contentType("application/json").content("{\"status\":\"CONTACTED\"}"))) {
            mvc.perform(auth(request, "CAR_SALES_STAFF", B)).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("LEAD_NOT_FOUND"));
        }
        mvc.perform(auth(get("/api/v1/sales/leads?assignedSalesStaffId="+A), "CAR_SALES_STAFF", A)).andExpect(status().isForbidden());
        mvc.perform(auth(get("/api/v1/sales/leads?assignedSalesStaffId=bad"), "CAR_SALES_STAFF", A)).andExpect(status().isForbidden());
        for (String role : List.of("SALES_MANAGER", "GENERAL_MANAGER")) {
            mvc.perform(auth(get("/api/v1/sales/leads?assignedSalesStaffId="+A), role, A)).andExpect(status().isOk());
        }
        when(customers.findById(CUSTOMER)).thenReturn(Optional.empty());
        when(customers.findByIdAndAssignedStaff(CUSTOMER, A)).thenReturn(Optional.empty());
        mvc.perform(auth(post("/api/v1/sales/leads"), "CAR_SALES_STAFF", A).contentType("application/json").content(createBody("CAR_SALES_STAFF")))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("CUSTOMER_NOT_FOUND"));
    }
    @Test void invalidStatusHasSixFieldsAndOnlyFromToDetails() throws Exception {
        lead.setStatus(LeadStatus.NEGOTIATING);
        var result = mvc.perform(auth(patch("/api/v1/sales/leads/"+ID+"/status"), "CAR_SALES_STAFF", A)
                .contentType("application/json").content("{\"status\":\"CONTACTED\"}"))
                .andExpect(status().isUnprocessableEntity()).andExpect(jsonPath("$.code").value("LEAD_STATUS_TRANSITION_INVALID"))
                .andExpect(jsonPath("$.details.from").value("NEGOTIATING")).andExpect(jsonPath("$.details.to").value("CONTACTED")).andReturn();
        var json = mapper.readTree(result.getResponse().getContentAsString());
        assertThat(json.size()).isEqualTo(6); assertThat(json.get("details").size()).isEqualTo(2);
        mvc.perform(auth(patch("/api/v1/sales/leads/"+ID+"/status"), "SALES_MANAGER", A)
                .contentType("application/json").content("{\"status\":\"WON\"}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("LEAD_STATUS_REQUIRES_SIGNED_CONTRACT"));
    }
    @Test void conversionAllowsNewLeadAndOnlyRejectsLostOrUnauthorizedAccess() throws Exception {
        lead.setStatus(LeadStatus.LOST);
        mvc.perform(auth(post("/api/v1/sales/leads/" + ID + "/convert-to-customer"), "CAR_SALES_STAFF", A)
                        .contentType("application/json").content(conversionBody()))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("LEAD_NOT_ELIGIBLE_FOR_CUSTOMER"));
        lead.setStatus(LeadStatus.NEW);
        mvc.perform(auth(post("/api/v1/sales/leads/" + ID + "/convert-to-customer"), "CAR_SALES_STAFF", B)
                        .contentType("application/json").content(conversionBody()))
                .andExpect(status().isNotFound());
        mvc.perform(auth(post("/api/v1/sales/leads/" + ID + "/convert-to-customer"), "GENERAL_MANAGER", A)
                        .contentType("application/json").content(conversionBody()))
                .andExpect(status().isForbidden());
        mvc.perform(auth(post("/api/v1/sales/leads/" + ID + "/convert-to-customer"), "CAR_SALES_STAFF", A)
                        .contentType("application/json").content(conversionBody()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.customerId").value(CUSTOMER.toString()))
                .andExpect(jsonPath("$.data.customerConvertedAt").isNotEmpty())
                .andExpect(jsonPath("$.data.customerConvertedBy").value(A.toString()));
        mvc.perform(auth(post("/api/v1/sales/leads/" + ID + "/convert-to-customer"), "SALES_MANAGER", B)
                        .contentType("application/json").content(conversionBody()))
                .andExpect(status().isOk());
    }
    @Test void invalidCreatePatchAndQueryAre400() throws Exception {
        String base = createBody("CAR_SALES_STAFF");
        for (String body : List.of("{}", base.replace("EVENT", "Website"), base.replace(":1", ":0"),
                base.substring(0, base.length()-1)+",\"assignedSalesStaffId\":null}",
                base.substring(0, base.length()-1)+",\"leadCode\":\"LEAD-2026-9999\"}",
                base.substring(0, base.length()-1)+",\"leadCode\":null}",
                base.substring(0, base.length()-1)+",\"aiScore\":10}", base.substring(0, base.length()-1)+",\"status\":\"NEW\"}")) {
            mvc.perform(auth(post("/api/v1/sales/leads"), "CAR_SALES_STAFF", A).contentType("application/json").content(body)).andExpect(status().isBadRequest());
        }
        mvc.perform(auth(post("/api/v1/sales/leads"), "SALES_MANAGER", A).contentType("application/json").content(base)).andExpect(status().isBadRequest());
        for (String body : List.of("{\"customerId\":null}", "{\"source\":null}", "{\"assignedSalesStaffId\":null}",
                "{\"leadCode\":\"LEAD-2026-9999\"}", "{\"leadCode\":null}",
                "{\"lastContactDate\":\"2026-11-21T10:00:00\"}", "{\"aiClassification\":\"HOT\"}", "{\"createdAt\":null}")) {
            mvc.perform(auth(patch("/api/v1/sales/leads/"+ID), "CAR_SALES_STAFF", A).contentType("application/json").content(body)).andExpect(status().isBadRequest());
        }
        for (String query : List.of("page=0", "pageSize=101", "sort=source,asc", "status=BAD", "source=BAD", "aiClassification=BAD", "customerId=bad")) {
            mvc.perform(auth(get("/api/v1/sales/leads?"+query), "SALES_MANAGER", A)).andExpect(status().isBadRequest());
        }
        mvc.perform(auth(get("/api/v1/sales/leads/not-a-uuid"), "CAR_SALES_STAFF", A)).andExpect(status().isBadRequest());
    }
    @Test void assignmentRoleMatrixAndValidationAndErrorShape() throws Exception {
        String path = "/api/v1/sales/leads/"+ID+"/assignment";
        String body = "{\"assignedSalesStaffId\":\""+B+"\"}";
        for (String role : com.mekong.sales.security.CurrentActor.ALLOWED_ROLES) {
            mvc.perform(auth(patch(path), role, A).contentType("application/json").content(body))
                    .andExpect(status().is(role.equals("SALES_MANAGER") ? 200 : 403));
        }
        mvc.perform(patch(path).contentType("application/json").content(body)).andExpect(status().isUnauthorized());
        for (String invalid : List.of("{}", "{\"assignedSalesStaffId\":null}", "{\"assignedSalesStaffId\":\"bad\"}",
                "{\"assignedSalesStaffId\":\"1-1-1-1-1\"}", body.substring(0,body.length()-1)+",\"extra\":true}")) {
            mvc.perform(auth(patch(path), "SALES_MANAGER", A).contentType("application/json").content(invalid))
                    .andExpect(status().isBadRequest());
        }
        mvc.perform(auth(patch("/api/v1/sales/leads/"+UUID.randomUUID()+"/assignment"), "SALES_MANAGER", A)
                .contentType("application/json").content(body)).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("LEAD_NOT_FOUND"));
        for (LeadStatus terminal : List.of(LeadStatus.WON, LeadStatus.LOST)) {
            lead.setStatus(terminal);
            var response = mvc.perform(auth(patch(path), "SALES_MANAGER", A).contentType("application/json").content(body))
                    .andExpect(status().isUnprocessableEntity()).andExpect(jsonPath("$.code").value("LEAD_ASSIGNMENT_NOT_ALLOWED"))
                    .andExpect(jsonPath("$.details.status").value(terminal.name())).andReturn();
            var tree = mapper.readTree(response.getResponse().getContentAsString());
            assertThat(tree.size()).isEqualTo(6); assertThat(tree.get("details").size()).isEqualTo(1);
        }
    }
    @Test void patchAndStatusPreserveOwnerAndOrdinaryPatchCannotAssign() throws Exception {
        String path = "/api/v1/sales/leads/"+ID;
        mvc.perform(auth(patch(path), "SALES_MANAGER", A).contentType("application/json")
                .content("{\"assignedSalesStaffId\":\""+B+"\"}")).andExpect(status().isBadRequest());
        mvc.perform(auth(patch(path), "CAR_SALES_STAFF", A).contentType("application/json").content("{\"source\":\"EVENT\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.assignedSalesStaffId").value(A.toString()));
        mvc.perform(auth(patch(path+"/status"), "CAR_SALES_STAFF", A).contentType("application/json").content("{\"status\":\"CONTACTED\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.assignedSalesStaffId").value(A.toString()));
    }
    @Test void overdueStrictBooleanAndAiScoreSortValidation() throws Exception {
        for (String valid : List.of("overdue=true", "overdue=false", "sort=aiScore,asc", "sort=aiScore,desc", "overdue=true&status=NEW&source=EVENT")) {
            mvc.perform(auth(get("/api/v1/sales/leads?"+valid), "SALES_MANAGER", A)).andExpect(status().isOk());
        }
        for (String invalid : List.of("overdue=abc", "overdue=yes", "overdue=1", "overdue=on", "overdue=", "overdue=TRUE", "sort=score,desc")) {
            mvc.perform(auth(get("/api/v1/sales/leads?"+invalid), "SALES_MANAGER", A)).andExpect(status().isBadRequest());
        }
    }
    @Test void createGeneratesLeadCodeAndGetAndPatchPreserveIt() throws Exception {
        var createResult = mvc.perform(auth(post("/api/v1/sales/leads"), "CAR_SALES_STAFF", A)
                        .contentType("application/json").content(createBody("CAR_SALES_STAFF")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.leadCode").value("LEAD-2026-1001"))
                .andReturn();
        var createdJson = mapper.readTree(createResult.getResponse().getContentAsString());
        String createdId = createdJson.at("/data/id").asText();
        String createdCode = createdJson.at("/data/leadCode").asText();
        assertThat(UUID.fromString(createdId)).isNotNull();
        assertThat(createdCode).isEqualTo("LEAD-2026-1001");

        mvc.perform(auth(get("/api/v1/sales/leads/" + createdId), "CAR_SALES_STAFF", A))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.id").value(createdId))
                .andExpect(jsonPath("$.data.leadCode").value(createdCode));

        mvc.perform(auth(patch("/api/v1/sales/leads/" + createdId), "CAR_SALES_STAFF", A)
                        .contentType("application/json").content("{\"source\":\"WEB_PORTAL\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.id").value(createdId))
                .andExpect(jsonPath("$.data.source").value("WEB_PORTAL"))
                .andExpect(jsonPath("$.data.leadCode").value(createdCode));

        mvc.perform(auth(patch("/api/v1/sales/leads/" + createdId), "CAR_SALES_STAFF", A)
                        .contentType("application/json").content("{}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.id").value(createdId))
                .andExpect(jsonPath("$.data.source").value("WEB_PORTAL"))
                .andExpect(jsonPath("$.data.leadCode").value(createdCode));

        mvc.perform(auth(get("/api/v1/sales/leads/" + createdId), "CAR_SALES_STAFF", A))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.id").value(createdId))
                .andExpect(jsonPath("$.data.leadCode").value(createdCode));
    }
    @Test void leadCodeGenerationFailureReturns503WithSixFieldEnvelope() throws Exception {
        when(leads.maxLeadCodeSuffix(anyString())).thenReturn(9999);
        var result = mvc.perform(auth(post("/api/v1/sales/leads"), "CAR_SALES_STAFF", A)
                        .contentType("application/json").content(createBody("CAR_SALES_STAFF")))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.status").value(503))
                .andExpect(jsonPath("$.code").value("LEAD_CODE_GENERATION_FAILED"))
                .andExpect(jsonPath("$.message").isNotEmpty())
                .andExpect(jsonPath("$.details").isMap())
                .andExpect(jsonPath("$.timestamp").isNotEmpty())
                .andExpect(jsonPath("$.path").value("/api/v1/sales/leads"))
                .andReturn();
        var json = mapper.readTree(result.getResponse().getContentAsString());
        assertThat(json.size()).isEqualTo(6);
        assertThat(json.get("details").size()).isZero();
    }
    @Test void createAndReadLeadExposesAiScoringMetadataOnGetAndList() throws Exception {
        when(leadScoring.scoreNew(any(), any(), any(), any()))
                .thenReturn(new com.mekong.sales.client.LeadScoringResult(
                        com.mekong.sales.client.LeadScoringResult.Status.SCORED,
                        new BigDecimal("88.50"), AiClassification.HOT, "rf-2026-12"));
        var createResult = mvc.perform(auth(post("/api/v1/sales/leads"), "CAR_SALES_STAFF", A)
                        .contentType("application/json").content(createBody("CAR_SALES_STAFF")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.score").value(88.50))
                .andExpect(jsonPath("$.data.temperature").value("HOT"))
                .andExpect(jsonPath("$.data.aiScoringStatus").value("SCORED"))
                .andExpect(jsonPath("$.data.aiModelVersion").value("rf-2026-12"))
                .andExpect(jsonPath("$.data.aiScoredAt").value("2026-11-29T14:00:00Z"))
                .andReturn();
        String createdId = mapper.readTree(createResult.getResponse().getContentAsString()).at("/data/id").asText();
        Lead createdLead = savedLeads.get(UUID.fromString(createdId));
        when(leads.findAll(org.mockito.ArgumentMatchers.<org.springframework.data.jpa.domain.Specification<Lead>>any(), any(Pageable.class)))
                .thenAnswer(i -> new PageImpl<Lead>(List.of(createdLead), i.getArgument(1), 1));

        mvc.perform(auth(get("/api/v1/sales/leads/" + createdId), "CAR_SALES_STAFF", A))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.aiScoringStatus").value("SCORED"))
                .andExpect(jsonPath("$.data.aiModelVersion").value("rf-2026-12"))
                .andExpect(jsonPath("$.data.aiScoredAt").value("2026-11-29T14:00:00Z"));

        mvc.perform(auth(get("/api/v1/sales/leads"), "CAR_SALES_STAFF", A))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].id").value(createdId))
                .andExpect(jsonPath("$.data[0].aiScoringStatus").value("SCORED"))
                .andExpect(jsonPath("$.data[0].aiModelVersion").value("rf-2026-12"))
                .andExpect(jsonPath("$.data[0].aiScoredAt").value("2026-11-29T14:00:00Z"));
    }
}
