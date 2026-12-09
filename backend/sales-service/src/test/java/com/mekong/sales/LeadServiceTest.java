package com.mekong.sales;

import com.mekong.sales.client.LeadScoringClient;
import com.mekong.sales.client.LeadScoringResult;
import com.mekong.sales.client.SalesStaffDirectory;
import com.mekong.sales.dto.request.CreateLeadRequest;
import com.mekong.sales.dto.request.LeadCustomerConversionRequest;
import com.mekong.sales.dto.response.LeadCustomerMatchResponse;
import com.mekong.sales.dto.response.LeadCustomerConversionPreview;
import com.mekong.sales.entity.*;
import com.mekong.sales.exception.LeadNotFoundException;
import com.mekong.sales.mapper.LeadMapper;
import com.mekong.sales.repository.*;
import com.mekong.sales.security.*;
import com.mekong.sales.service.*;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.SimpleTransactionStatus;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class LeadServiceTest {
    private final LeadRepository leads = mock(LeadRepository.class);
    private final CustomerRepository customers = mock(CustomerRepository.class);
    private final CurrentActorProvider actors = mock(CurrentActorProvider.class);
    private final Clock clock = Clock.fixed(Instant.parse("2026-11-21T10:00:00.123456Z"), ZoneOffset.UTC);
    private final jakarta.persistence.EntityManager entityManager = mock(jakarta.persistence.EntityManager.class);
    private final LeadAssignmentRepository assignments = mock(LeadAssignmentRepository.class);
    private final SalesStaffDirectory salesStaff = mock(SalesStaffDirectory.class);
    private final CustomerService customerService = mock(CustomerService.class);
    private final jakarta.persistence.Query lockQuery = mock(jakarta.persistence.Query.class);
    private final LeadCodeGenerator codes = new LeadCodeGenerator(leads, entityManager);
    private final PlatformTransactionManager transactions = mock(PlatformTransactionManager.class);
    private final LeadScoringClient scoring = mock(LeadScoringClient.class);
    private final LeadService service = new LeadService(leads, customers, actors, new LeadMapper(), clock,
            entityManager, assignments, codes, transactions, salesStaff, customerService, scoring);
    private final UUID owner = UUID.randomUUID();
    private final UUID id = UUID.randomUUID();
    private final UUID customerId = UUID.randomUUID();
    private Lead lead;

    @BeforeEach
    void setup() {
        when(actors.current()).thenReturn(new CurrentActor(owner, Set.of("CAR_SALES_STAFF")));
        when(salesStaff.isActiveSalesStaff(owner)).thenReturn(true);
        lead = new Lead();
        org.springframework.test.util.ReflectionTestUtils.setField(lead, "leadId", id);
        lead.setAssignedSalesStaffId(owner);
        lead.setContactFullName("TEST-P3 Customer");
        lead.setContactPhone("0999300001");
        lead.setContactEmail("customer@example.com");
        lead.setContactAddress("Test address");
        lead.setSource(LeadSource.WEB_PORTAL);
        lead.setInterestedModelId(1);
        lead.setStatus(LeadStatus.NEW);
        lead.setAiScore(new BigDecimal("0.00"));
        lead.setAiClassification(AiClassification.COLD);
        lead.setLeadCode("LEAD-2026-0001");
        when(entityManager.createNativeQuery("SELECT pg_advisory_xact_lock(:key)")).thenReturn(lockQuery);
        when(lockQuery.setParameter(eq("key"), anyLong())).thenReturn(lockQuery);
        when(lockQuery.getSingleResult()).thenReturn(null);
        when(leads.maxLeadCodeSuffix("^LEAD-2026-[0-9]{4}$")).thenReturn(1000);
        when(transactions.getTransaction(any())).thenReturn(new SimpleTransactionStatus());
        when(leads.lockByIdAndOwner(id, owner)).thenReturn(Optional.of(lead));
        when(leads.findByLeadIdAndAssignedSalesStaffId(id, owner)).thenReturn(Optional.of(lead));
        when(leads.findAll(any(org.springframework.data.jpa.domain.Specification.class), any(Pageable.class)))
                .thenReturn(new org.springframework.data.domain.PageImpl<>(List.of(lead)));
        when(scoring.scoreNew(any(), any(), any(), any()))
                .thenReturn(LeadScoringResult.unscored(LeadScoringResult.Status.DISABLED));
        when(leads.saveAndFlush(any())).thenAnswer(invocation -> invocation.getArgument(0));
        doAnswer(invocation -> {
            org.springframework.test.util.ReflectionTestUtils.setField(invocation.getArgument(0, Lead.class), "updatedAt",
                    OffsetDateTime.parse("2026-11-21T10:00:00.123456Z"));
            return null;
        }).when(entityManager).refresh(any(Lead.class));
    }

    private CreateLeadRequest createRequest() {
        var request = new CreateLeadRequest();
        request.setInterestedModelId(1);
        request.setSource(LeadSource.WEB_PORTAL);
        request.setContactFullName("New customer");
        request.setContactPhone("0912345678");
        request.setContactEmail("new@example.com");
        request.setContactAddress("New address");
        return request;
    }

    @Test
    void createsSelfAssignedLeadWithGeneratedCodeAndTemporaryAiDefaults() {
        var response = service.create(createRequest());
        assertThat(response.assignedSalesStaffId()).isEqualTo(owner);
        assertThat(response.score()).isEqualByComparingTo("0");
        assertThat(response.temperature()).isEqualTo(AiClassification.COLD);
        assertThat(response.status()).isEqualTo(LeadStatus.NEW);
        assertThat(response.leadCode()).isEqualTo("LEAD-2026-1001");
        assertThat(response.customerId()).isNull();
        verify(customers, never()).save(any());
    }

    @Test
    void createsLegacyCustomerLinkedLeadUsingCustomerProfileContact() {
        var customer = new Customer();
        org.springframework.test.util.ReflectionTestUtils.setField(customer, "customerId", customerId);
        customer.setFullName("Existing customer");
        customer.setPhone("0987654321");
        customer.setEmail("existing@example.com");
        customer.setAddress("Existing address");
        when(customerService.findForLead(customerId)).thenReturn(customer);
        var request = createRequest();
        request.setCustomerId(customerId.toString());

        var response = service.create(request);

        assertThat(response.customerId()).isEqualTo(customerId);
        var saved = org.mockito.ArgumentCaptor.forClass(Lead.class);
        verify(leads).saveAndFlush(saved.capture());
        assertThat(saved.getValue().getContactFullName()).isEqualTo("Existing customer");
        assertThat(saved.getValue().getContactPhone()).isEqualTo("0987654321");
        assertThat(saved.getValue().getContactEmail()).isEqualTo("existing@example.com");
        assertThat(saved.getValue().getContactAddress()).isEqualTo("Existing address");
    }

    @Test
    void managerMustProvideAnActiveSalesStaffAssignee() {
        when(actors.current()).thenReturn(new CurrentActor(UUID.randomUUID(), Set.of("SALES_MANAGER")));
        var request = createRequest();
        assertThatThrownBy(() -> service.create(request))
                .isInstanceOf(org.springframework.web.server.ResponseStatusException.class);
        request.setAssignedSalesStaffId(owner.toString());
        assertThat(service.create(request).assignedSalesStaffId()).isEqualTo(owner);
        verify(salesStaff).isActiveSalesStaff(owner);
    }

    @Test
    void convertsLeadToSelectedCustomerAndRecordsConversionOnce() {
        lead.setStatus(LeadStatus.WON);
        lead.setCustomerId(null);
        var customer = new Customer();
        org.springframework.test.util.ReflectionTestUtils.setField(customer, "customerId", customerId);
        customer.setFullName("TEST-P3 Customer");
        customer.setPhone("0999300001");
        customer.setEmail("customer@example.com");
        var candidate = new LeadCustomerMatchResponse(customerId, customer.getFullName(), customer.getPhone(),
                customer.getEmail(), List.of("PHONE"));
        when(customerService.findLeadCustomerMatches(lead.getContactPhone(), lead.getContactEmail(), null))
                .thenReturn(new LeadCustomerConversionPreview(List.of(candidate), false));
        when(customers.findById(customerId)).thenReturn(Optional.of(customer));

        var request = new LeadCustomerConversionRequest(customerId, false);
        var converted = service.convertToCustomer(id, request);
        assertThat(converted.customerId()).isEqualTo(customerId);
        assertThat(converted.customerConvertedAt()).isEqualTo(OffsetDateTime.parse("2026-11-21T10:00:00.123456Z"));
        assertThat(converted.customerConvertedBy()).isEqualTo(owner);
        service.convertToCustomer(id, request);
        verify(leads, times(1)).saveAndFlush(lead);
    }

    @Test
    void staffCannotReadOrUpdateAnotherUsersLead() {
        UUID otherId = UUID.randomUUID();
        when(leads.findByLeadIdAndAssignedSalesStaffId(otherId, owner)).thenReturn(Optional.empty());
        when(leads.lockByIdAndOwner(otherId, owner)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.get(otherId)).isInstanceOf(LeadNotFoundException.class);
        assertThatThrownBy(() -> service.patch(otherId, new com.mekong.sales.dto.request.PatchLeadRequest()))
                .isInstanceOf(LeadNotFoundException.class);
    }

    @Test
    void scoresOutsideWriteTransactionAndRetryDoesNotRepeatAiCall() {
        when(scoring.scoreNew(any(), any(), any(), any()))
                .thenReturn(new LeadScoringResult(LeadScoringResult.Status.SCORED, new BigDecimal("84.50"), AiClassification.HOT, "rf-v1"));
        var dup = new org.hibernate.exception.ConstraintViolationException(
                "dup", new java.sql.SQLException("dup", "23505"), "leads_lead_code_key");
        when(leads.saveAndFlush(any()))
                .thenThrow(new org.springframework.dao.DataIntegrityViolationException("dup", dup))
                .thenAnswer(invocation -> invocation.getArgument(0));

        var created = service.create(createRequest());
        assertThat(created.score()).isEqualByComparingTo("84.50");
        assertThat(created.temperature()).isEqualTo(AiClassification.HOT);
        assertThat(created.aiScoringStatus()).isEqualTo("SCORED");
        assertThat(created.aiModelVersion()).isEqualTo("rf-v1");
        assertThat(created.aiScoredAt()).isEqualTo(OffsetDateTime.parse("2026-11-21T10:00:00.123456Z"));

        var order = inOrder(scoring, transactions);
        order.verify(scoring, times(1)).scoreNew(eq(LeadSource.WEB_PORTAL), eq(1), isNull(), isNull());
        order.verify(transactions, times(2)).getTransaction(any());
        verifyNoMoreInteractions(scoring);
    }

    @Test
    void aiFailureStillCreatesLeadWithoutProvenanceAndGetListReadMetadata() {
        when(scoring.scoreNew(any(), any(), any(), any()))
                .thenReturn(LeadScoringResult.unscored(LeadScoringResult.Status.UNAVAILABLE));
        var created = service.create(createRequest());
        assertThat(created.score()).isEqualByComparingTo("0.00");
        assertThat(created.temperature()).isEqualTo(AiClassification.COLD);
        assertThat(created.aiScoringStatus()).isEqualTo("UNAVAILABLE");
        assertThat(created.aiModelVersion()).isNull();
        assertThat(created.aiScoredAt()).isNull();

        lead.recordInitialScoring(
                new LeadScoringResult(LeadScoringResult.Status.SCORED, new BigDecimal("77.25"), AiClassification.WARM, "rf-v2"),
                OffsetDateTime.parse("2026-11-21T10:00:00.123456Z"));
        var fetched = service.get(id);
        assertThat(fetched.score()).isEqualByComparingTo("77.25");
        assertThat(fetched.temperature()).isEqualTo(AiClassification.WARM);
        assertThat(fetched.aiScoringStatus()).isEqualTo("SCORED");
        assertThat(fetched.aiModelVersion()).isEqualTo("rf-v2");
        assertThat(fetched.aiScoredAt()).isEqualTo(OffsetDateTime.parse("2026-11-21T10:00:00.123456Z"));

        var page = service.list(new com.mekong.sales.dto.request.LeadListRequest());
        assertThat(page.data()).hasSize(1);
        assertThat(page.data().get(0).aiScoringStatus()).isEqualTo("SCORED");
        assertThat(page.data().get(0).aiModelVersion()).isEqualTo("rf-v2");
        assertThat(page.data().get(0).aiScoredAt()).isEqualTo(OffsetDateTime.parse("2026-11-21T10:00:00.123456Z"));
    }

    @ParameterizedTest
    @ValueSource(ints = {4, 5, 6, 7, 8})
    void createsAndReadsCatalogLeadWhenRealScoringClientDoesNotSupportItsModel(int modelId) {
        var builder = RestClient.builder().baseUrl("http://ai.example");
        var server = MockRestServiceServer.bindTo(builder).build();
        var realScoring = new LeadScoringClient(builder.build(), true, List.of(1, 2, 3));
        var catalogService = new LeadService(leads, customers, actors, new LeadMapper(), clock,
                entityManager, assignments, codes, transactions, salesStaff, customerService, realScoring);
        var request = createRequest();
        request.setInterestedModelId(modelId);
        request.setBudgetMin(new BigDecimal("500000000.00"));
        request.setBudgetMax(new BigDecimal("1000000000.00"));
        when(leads.saveAndFlush(any())).thenAnswer(invocation -> {
            Lead persisted = invocation.getArgument(0);
            org.springframework.test.util.ReflectionTestUtils.setField(persisted, "leadId", id);
            return persisted;
        });

        var created = catalogService.create(request);

        var captured = org.mockito.ArgumentCaptor.forClass(Lead.class);
        verify(leads).saveAndFlush(captured.capture());
        Lead stored = captured.getValue();
        assertThat(stored.getInterestedModelId()).isEqualTo(modelId);
        assertThat(stored.getBudgetMin()).isEqualByComparingTo("500000000.00");
        assertThat(stored.getBudgetMax()).isEqualByComparingTo("1000000000.00");
        // Read back the actual object produced by create, not the unrelated setup fixture.
        when(leads.findByLeadIdAndAssignedSalesStaffId(id, owner)).thenReturn(Optional.of(stored));
        when(leads.findAll(any(org.springframework.data.jpa.domain.Specification.class), any(Pageable.class)))
                .thenReturn(new org.springframework.data.domain.PageImpl<>(List.of(stored)));

        var fetched = catalogService.get(id);
        var page = catalogService.list(new com.mekong.sales.dto.request.LeadListRequest());
        assertThat(page.data()).hasSize(1);
        for (var response : List.of(created, fetched, page.data().get(0))) {
            assertThat(response.id()).isEqualTo(id);
            assertThat(response.interestedModelId()).isEqualTo(modelId);
            assertThat(response.status()).isEqualTo(LeadStatus.NEW);
            assertThat(response.score()).isEqualByComparingTo("0.00");
            assertThat(response.temperature()).isEqualTo(AiClassification.COLD);
            assertThat(response.aiScoringStatus()).isEqualTo("UNSUPPORTED_INPUT");
            assertThat(response.aiModelVersion()).isNull();
            assertThat(response.aiScoredAt()).isNull();
        }
        // Full budgets isolate unsupported-model fallback from missing-data fallback; no HTTP is expected.
        server.verify();
        verifyNoInteractions(scoring);
    }
}
