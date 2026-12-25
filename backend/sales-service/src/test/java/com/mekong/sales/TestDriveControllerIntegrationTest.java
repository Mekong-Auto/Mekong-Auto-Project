package com.mekong.sales;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.sales.dto.response.TestDriveResponse;
import com.mekong.sales.entity.TestDriveStatus;
import com.mekong.sales.repository.*;
import com.mekong.sales.service.TestDriveService;
import java.time.OffsetDateTime;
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

@SpringBootTest(properties = {"debug=false", "sales.security.dev-auth-enabled=true",
        "sales.vehicle.dev-jdbc-enabled=false",
        "sales.features.vin-reservations-enabled=false",
        "sales.features.quotations-enabled=false",
        "sales.features.test-drives-enabled=true",
        "spring.autoconfigure.exclude=org.springframework.boot.autoconfigure.jdbc.DataSourceAutoConfiguration,org.springframework.boot.autoconfigure.orm.jpa.HibernateJpaAutoConfiguration"})
@AutoConfigureMockMvc @ActiveProfiles("dev")
class TestDriveControllerIntegrationTest {
    private static final String USER = "11111111-1111-4111-8111-111111111104";
    private static final UUID ID = UUID.fromString("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
    private static final String BASE = "/api/v1/sales/test-drives";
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
    @MockitoBean TestDriveRepository appointments;
    @MockitoBean TestDriveLockRepository locks;
    @MockitoBean TestDriveService service;
    @MockitoBean com.mekong.sales.client.VehicleClient vehicles;
    @MockitoBean LeadAssignmentRepository assignments;
    @MockitoBean QuotationRepository quotations;
    @MockitoBean PromotionRepository promotions;
    private final String create = "{\"leadId\":\""+ID+"\",\"vin\":\"MR2KUAAG4N0040869\",\"appointmentDate\":\"2030-01-01T09:00:00+07:00\",\"licenseImageUrl\":\"https://example.com/test-p5.jpg\"}";
    @BeforeEach void setup() {
        var response = new TestDriveResponse(ID, ID, ID, null, UUID.fromString(USER), "MR2KUAAG4N0040869",
                OffsetDateTime.parse("2030-01-01T02:00:00Z"), "https://example.com/test-p5.jpg", TestDriveStatus.SCHEDULED, null,
                OffsetDateTime.parse("2030-01-01T03:00:00Z"), OffsetDateTime.parse("2026-11-22T01:00:00Z"),
                null, null, null, null);
        when(service.create(any())).thenReturn(response); when(service.get(any())).thenReturn(response);
        when(service.patch(any(), any())).thenReturn(response); when(service.status(any(), any())).thenReturn(response);
        when(service.feedback(any(), any())).thenReturn(response);
        when(service.assignment(any(), any())).thenReturn(response);
        when(service.list(any())).thenReturn(new com.mekong.sales.dto.response.ApiResponse<>(List.of(response), null,
                new com.mekong.sales.dto.response.PaginationMeta(1,20,1,1)));
    }
    private org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder auth(
            org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder request, String role) {
        return request.header("X-Dev-Role", role).header("X-Dev-User-Id", USER);
    }
    @Test void sixRolesAcrossSixEndpointsAndAnonymous() throws Exception {
        for (String role : com.mekong.sales.security.CurrentActor.ALLOWED_ROLES) {
            boolean read = List.of("CAR_SALES_STAFF", "SALES_MANAGER", "GENERAL_MANAGER").contains(role);
            boolean write = List.of("CAR_SALES_STAFF", "SALES_MANAGER").contains(role);
            mvc.perform(auth(post(BASE), role).contentType("application/json").content(create)).andExpect(status().is(write?201:403));
            mvc.perform(auth(get(BASE), role)).andExpect(status().is(read?200:403));
            mvc.perform(auth(get(BASE+"/"+ID), role)).andExpect(status().is(read?200:403));
            mvc.perform(auth(patch(BASE+"/"+ID), role).contentType("application/json").content("{}"))
                    .andExpect(status().is(write?200:403));
            mvc.perform(auth(patch(BASE+"/"+ID+"/status"), role).contentType("application/json").content("{\"status\":\"COMPLETED\"}"))
                    .andExpect(status().is(write?200:403));
            mvc.perform(auth(patch(BASE+"/"+ID+"/feedback"), role).contentType("application/json").content("{\"feedbackNotes\":\"TEST-P5\"}"))
                    .andExpect(status().is(write?200:403));
            mvc.perform(auth(patch(BASE+"/"+ID+"/assignment"), role).contentType("application/json")
                    .content("{\"salesStaffId\":\""+USER+"\"}"))
                    .andExpect(status().is("SALES_MANAGER".equals(role) ? 200 : 403));
        }
        for (var request : List.of(post(BASE).contentType("application/json").content(create),get(BASE),get(BASE+"/"+ID),
                patch(BASE+"/"+ID).contentType("application/json").content("{}"),
                patch(BASE+"/"+ID+"/status").contentType("application/json").content("{\"status\":\"COMPLETED\"}"),
                patch(BASE+"/"+ID+"/feedback").contentType("application/json").content("{\"feedbackNotes\":null}"),
                patch(BASE+"/"+ID+"/assignment").contentType("application/json").content("{\"salesStaffId\":\""+USER+"\"}"))) {
            mvc.perform(request).andExpect(status().isUnauthorized());
        }
    }
    @Test void invalidBodyAndQueryAndStaffFilterAreRejected() throws Exception {
        for (String field : List.of("customerId","salesStaffId","durationMinutes","endAt","status","createdAt")) {
            mvc.perform(auth(post(BASE), "CAR_SALES_STAFF").contentType("application/json")
                    .content(create.substring(0,create.length()-1)+",\""+field+"\":null}"))
                    .andExpect(status().isBadRequest());
        }
        for (String invalid : List.of("{}", create.replace("MR2KUAAG4N0040869","SHORT"),
                create.replace("MR2KUAAG4N0040869","TSTP5XXX000000001"),
                create.replace("MR2KUAAG4N0040869","TSTP5IXX000000001"), create.replace("https://example.com/test-p5.jpg","file:///private"),
                create.replace("09:00:00+07:00","09:00:00"))) {
            mvc.perform(auth(post(BASE), "CAR_SALES_STAFF").contentType("application/json").content(invalid)).andExpect(status().isBadRequest());
        }
        for (String query : List.of("leadId=bad","status=BAD","from=2026-01-01T10:00:00","sort=vin,asc","pageSize=101",
                "from=2026-01-02T10:00:00Z&to=2026-01-01T10:00:00Z")) {
            mvc.perform(auth(get(BASE+"?"+query),"SALES_MANAGER")).andExpect(status().isBadRequest());
        }
        mvc.perform(auth(get(BASE+"?salesStaffId=bad"),"CAR_SALES_STAFF")).andExpect(status().isForbidden());
        mvc.perform(auth(patch(BASE+"/"+ID+"/feedback"),"CAR_SALES_STAFF").contentType("application/json").content("{}"))
                .andExpect(status().isBadRequest());
        mvc.perform(auth(patch(BASE+"/"+ID+"/feedback"),"CAR_SALES_STAFF").contentType("application/json")
                .content("{\"feedbackNotes\":\""+"x".repeat(1001)+"\"}")).andExpect(status().isBadRequest());
        for (String badAssign : List.of("{}", "{\"salesStaffId\":null}", "{\"salesStaffId\":\"bad\"}",
                "{\"salesStaffId\":\""+USER+"\",\"reason\":\"x\"}")) {
            mvc.perform(auth(patch(BASE+"/"+ID+"/assignment"), "SALES_MANAGER").contentType("application/json").content(badAssign))
                    .andExpect(status().isBadRequest());
        }
    }
    @Test void vehicleUnavailableDuringRequestNeverWritesOrLeaksInternals() throws Exception {
        var actor = mock(com.mekong.sales.security.CurrentActorProvider.class);
        UUID owner = UUID.fromString(USER);
        when(actor.current()).thenReturn(new com.mekong.sales.security.CurrentActor(owner, Set.of("CAR_SALES_STAFF")));
        var lead = new com.mekong.sales.entity.Lead();
        lead.setCustomerId(ID);
        lead.setAssignedSalesStaffId(owner);
        lead.setStatus(com.mekong.sales.entity.LeadStatus.NEW);
        when(leads.findById(ID)).thenReturn(Optional.of(lead));
        @SuppressWarnings("unchecked")
        org.springframework.beans.factory.ObjectProvider<com.mekong.sales.client.VehicleClient> provider =
                mock(org.springframework.beans.factory.ObjectProvider.class);
        when(provider.getIfAvailable()).thenReturn(vehicles);
        var failure = com.mekong.sales.exception.TestDriveException.vehicleUnavailable();
        failure.initCause(new java.sql.SQLException("jdbc:postgresql://private-host/db SELECT private_column password=secret"));
        when(vehicles.findByVin(anyString())).thenThrow(failure);
        var actual = new TestDriveService(appointments, locks, leads, customers, actor,
                new com.mekong.sales.mapper.TestDriveMapper(),
                java.time.Clock.fixed(java.time.Instant.parse("2026-11-22T00:00:00Z"), java.time.ZoneOffset.UTC),
                new com.mekong.sales.config.TestDriveProperties(60, 5), provider, entityManager, transactionManager);
        when(service.create(any())).thenAnswer(call -> actual.create(call.getArgument(0)));
        var result = mvc.perform(auth(post(BASE), "CAR_SALES_STAFF").contentType("application/json").content(create))
                .andExpect(status().isServiceUnavailable()).andExpect(jsonPath("$.status").value(503))
                .andExpect(jsonPath("$.code").value("VEHICLE_SERVICE_UNAVAILABLE"))
                .andExpect(jsonPath("$.details").isMap()).andExpect(jsonPath("$.message").isString())
                .andExpect(jsonPath("$.timestamp").isString()).andExpect(jsonPath("$.path").value(BASE)).andReturn();
        String response = result.getResponse().getContentAsString();
        assertThat(mapper.readTree(response).size()).isEqualTo(6);
        assertThat(response).doesNotContain("jdbc:", "private-host", "SELECT", "password", "secret");
        verifyNoInteractions(appointments, locks, transactionManager, entityManager);
        verify(leads, never()).lockByIdAndOwner(any(), any());
    }
    @Test void lockTimeoutAtAdvisoryOrRowLockHasSafeSixField503() throws Exception {
        when(service.create(any())).thenThrow(com.mekong.sales.exception.TestDriveException.lockTimeout());
        var first=mvc.perform(auth(post(BASE),"SALES_MANAGER").contentType("application/json").content(create))
                .andExpect(status().isServiceUnavailable()).andExpect(jsonPath("$.code").value("TEST_DRIVE_LOCK_TIMEOUT")).andReturn();
        assertThat(mapper.readTree(first.getResponse().getContentAsString()).size()).isEqualTo(6);
        when(service.patch(any(),any())).thenThrow(new org.springframework.dao.CannotAcquireLockException("private SQL",
                new java.sql.SQLException("private constraint", "55P03")));
        mvc.perform(auth(patch(BASE+"/"+ID),"SALES_MANAGER").contentType("application/json").content("{}"))
                .andExpect(status().isServiceUnavailable()).andExpect(jsonPath("$.code").value("TEST_DRIVE_LOCK_TIMEOUT"))
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("private"))));
    }
}
