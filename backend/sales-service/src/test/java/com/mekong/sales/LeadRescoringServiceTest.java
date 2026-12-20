package com.mekong.sales;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.sales.client.LeadScoringClient;
import com.mekong.sales.client.LeadScoringClient.LeadScoringInput;
import com.mekong.sales.client.LeadScoringResult;
import com.mekong.sales.client.SalesStaffDirectory;
import com.mekong.sales.client.VehicleClient;
import com.mekong.sales.client.VehicleVariantInfo;
import com.mekong.sales.config.LeadActivityProperties;
import com.mekong.sales.config.QuotationProperties;
import com.mekong.sales.config.TestDriveProperties;
import com.mekong.sales.dto.request.CreateLeadActivityRequest;
import com.mekong.sales.dto.request.CreateQuotationRequest;
import com.mekong.sales.dto.request.PatchLeadRequest;
import com.mekong.sales.dto.request.TestDriveStatusRequest;
import com.mekong.sales.entity.AiClassification;
import com.mekong.sales.entity.Lead;
import com.mekong.sales.entity.LeadActivityType;
import com.mekong.sales.entity.LeadSource;
import com.mekong.sales.entity.LeadStatus;
import com.mekong.sales.entity.SalesQuotation;
import com.mekong.sales.entity.TestDriveAppointment;
import com.mekong.sales.entity.TestDriveStatus;
import com.mekong.sales.exception.LeadActivityException;
import com.mekong.sales.exception.QuotationException;
import com.mekong.sales.exception.TestDriveException;
import com.mekong.sales.mapper.LeadMapper;
import com.mekong.sales.mapper.QuotationMapper;
import com.mekong.sales.mapper.TestDriveMapper;
import com.mekong.sales.repository.CustomerRepository;
import com.mekong.sales.repository.LeadActivityRepository;
import com.mekong.sales.repository.LeadAssignmentRepository;
import com.mekong.sales.repository.LeadRepository;
import com.mekong.sales.repository.PromotionRepository;
import com.mekong.sales.repository.QuotationRepository;
import com.mekong.sales.repository.TestDriveLockRepository;
import com.mekong.sales.repository.TestDriveRepository;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.security.CurrentActorProvider;
import com.mekong.sales.service.CustomerService;
import com.mekong.sales.service.LeadActivityService;
import com.mekong.sales.service.LeadCodeGenerator;
import com.mekong.sales.service.LeadRescoringService;
import com.mekong.sales.service.LeadService;
import com.mekong.sales.service.PromotionEligibilityPolicy;
import com.mekong.sales.service.PromotionPricingPolicy;
import com.mekong.sales.service.QuotationCodeGenerator;
import com.mekong.sales.service.QuotationPricingPolicy;
import com.mekong.sales.service.QuotationService;
import com.mekong.sales.service.TestDriveService;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.SimpleTransactionStatus;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

class LeadRescoringServiceTest {

    private static final UUID LEAD_ID = UUID.fromString("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
    private static final UUID STAFF_ID = UUID.fromString("11111111-1111-4111-8111-111111111104");

    private static PlatformTransactionManager trackingTxManager(AtomicReference<Boolean> txActiveDuringAi) {
        return new PlatformTransactionManager() {
            @Override
            public TransactionStatus getTransaction(TransactionDefinition definition) {
                if (txActiveDuringAi != null) {
                    TransactionSynchronizationManager.setActualTransactionActive(true);
                }
                return new SimpleTransactionStatus();
            }

            @Override
            public void commit(TransactionStatus status) {
                if (txActiveDuringAi != null) {
                    TransactionSynchronizationManager.setActualTransactionActive(false);
                }
            }

            @Override
            public void rollback(TransactionStatus status) {
                if (txActiveDuringAi != null) {
                    TransactionSynchronizationManager.setActualTransactionActive(false);
                }
            }
        };
    }

    private static Lead baseLead(OffsetDateTime now) {
        Lead lead = new Lead();
        ReflectionTestUtils.setField(lead, "leadId", LEAD_ID);
        lead.setLeadCode("LD-2026-0001");
        lead.setAssignedSalesStaffId(STAFF_ID);
        lead.setSource(LeadSource.WEB_PORTAL);
        lead.setInterestedModelId(1);
        lead.setBudgetMin(new BigDecimal("500000000.00"));
        lead.setBudgetMax(new BigDecimal("800000000.00"));
        lead.setStatus(LeadStatus.CONTACTED);
        lead.setLastContactDate(now.minusDays(2));
        lead.setNextFollowUpDate(now.plusDays(3));
        ReflectionTestUtils.setField(lead, "createdAt", now.minusDays(10));
        ReflectionTestUtils.setField(lead, "updatedAt", now.minusHours(1));
        lead.recordInitialScoring(
                new LeadScoringResult(LeadScoringResult.Status.SCORED, new BigDecimal("42.00"), AiClassification.WARM, "v1"),
                now.minusHours(2));
        return lead;
    }

    @Test
    void rescoreCallsAiOutsideTransactionWithRealLeadIdAndBusinessFeatures() {
        LeadRepository leads = mock(LeadRepository.class);
        TestDriveRepository testDrives = mock(TestDriveRepository.class);
        QuotationRepository quotations = mock(QuotationRepository.class);
        LeadScoringClient scoring = mock(LeadScoringClient.class);
        OffsetDateTime t0 = OffsetDateTime.parse("2026-12-20T04:00:00Z");
        Clock clock = Clock.fixed(t0.toInstant(), ZoneOffset.UTC);
        AtomicReference<Boolean> txFlag = new AtomicReference<>();

        Lead lead = baseLead(t0);
        when(leads.findById(LEAD_ID)).thenReturn(Optional.of(lead));
        when(leads.lockById(LEAD_ID)).thenReturn(Optional.of(lead));
        when(leads.saveAndFlush(lead)).thenReturn(lead);
        when(testDrives.existsByLeadIdAndStatus(LEAD_ID, TestDriveStatus.COMPLETED)).thenReturn(true);
        when(quotations.existsByLeadId(LEAD_ID)).thenReturn(true);
        when(scoring.scoreLead(any())).thenAnswer(inv -> {
            assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isFalse();
            LeadScoringInput input = inv.getArgument(0);
            assertThat(input.leadId()).isEqualTo(LEAD_ID);
            assertThat(input.daysSinceLastContact()).isEqualTo(2L);
            assertThat(input.leadAgeDays()).isEqualTo(10L);
            assertThat(input.daysToNextFollowUp()).isEqualTo(3L);
            assertThat(input.hasTestDrive()).isTrue();
            assertThat(input.hasQuotation()).isTrue();
            return new LeadScoringResult(LeadScoringResult.Status.SCORED, new BigDecimal("88.50"), AiClassification.HOT, "v2");
        });

        var service = new LeadRescoringService(leads, testDrives, quotations, scoring, clock, trackingTxManager(txFlag));
        boolean applied = service.rescore(LEAD_ID);

        assertThat(applied).isTrue();
        assertThat(lead.getAiScore()).isEqualByComparingTo("88.50");
        assertThat(lead.getAiClassification()).isEqualTo(AiClassification.HOT);
        assertThat(lead.getAiModelVersion()).isEqualTo("v2");
        assertThat(lead.getAiScoringStatus()).isEqualTo("SCORED");
        verify(leads).saveAndFlush(lead);
    }

    @Test
    void rescorePreservesLatestValidScoreWhenAiFailsOrThrows() {
        LeadRepository leads = mock(LeadRepository.class);
        TestDriveRepository testDrives = mock(TestDriveRepository.class);
        QuotationRepository quotations = mock(QuotationRepository.class);
        LeadScoringClient scoring = mock(LeadScoringClient.class);
        OffsetDateTime t0 = OffsetDateTime.parse("2026-12-20T04:00:00Z");
        Clock clock = Clock.fixed(t0.toInstant(), ZoneOffset.UTC);

        Lead lead = baseLead(t0);
        when(leads.findById(LEAD_ID)).thenReturn(Optional.of(lead));
        when(scoring.scoreLead(any())).thenReturn(LeadScoringResult.unscored(LeadScoringResult.Status.UNAVAILABLE));

        var service = new LeadRescoringService(leads, testDrives, quotations, scoring, clock, trackingTxManager(null));
        assertThat(service.rescore(LEAD_ID)).isFalse();
        assertThat(lead.getAiScore()).isEqualByComparingTo("42.00");
        assertThat(lead.getAiClassification()).isEqualTo(AiClassification.WARM);
        assertThat(lead.getAiModelVersion()).isEqualTo("v1");
        assertThat(lead.getAiScoringStatus()).isEqualTo("SCORED");
        verify(leads, never()).lockById(any());

        when(scoring.scoreLead(any())).thenThrow(new IllegalStateException("unexpected error"));
        assertThat(service.rescore(LEAD_ID)).isFalse();
        assertThat(lead.getAiScore()).isEqualByComparingTo("42.00");
    }

    @Test
    void rescoreDiscardsStaleOrLateAiResponseWhenLeadOrRelatedStateChangedInFlight() {
        LeadRepository leads = mock(LeadRepository.class);
        TestDriveRepository testDrives = mock(TestDriveRepository.class);
        QuotationRepository quotations = mock(QuotationRepository.class);
        LeadScoringClient scoring = mock(LeadScoringClient.class);
        OffsetDateTime t0 = OffsetDateTime.parse("2026-12-20T04:00:00Z");
        Clock clock = Clock.fixed(t0.toInstant(), ZoneOffset.UTC);

        Lead snapshotLead = baseLead(t0);
        Lead newerLead = baseLead(t0);
        // Simulate another rescore committing while AI call A was in-flight
        newerLead.applyRescoring(
                new LeadScoringResult(LeadScoringResult.Status.SCORED, new BigDecimal("77.00"), AiClassification.HOT, "v2"),
                t0.plusSeconds(1));

        when(leads.findById(LEAD_ID)).thenReturn(Optional.of(snapshotLead));
        when(leads.lockById(LEAD_ID)).thenReturn(Optional.of(newerLead));
        when(scoring.scoreLead(any())).thenReturn(
                new LeadScoringResult(LeadScoringResult.Status.SCORED, new BigDecimal("30.00"), AiClassification.COLD, "v1-late"));

        var service = new LeadRescoringService(leads, testDrives, quotations, scoring, clock, trackingTxManager(null));
        boolean applied = service.rescore(LEAD_ID);

        assertThat(applied).isFalse();
        assertThat(newerLead.getAiScore()).isEqualByComparingTo("77.00");
        assertThat(newerLead.getAiClassification()).isEqualTo(AiClassification.HOT);
        verify(leads, never()).saveAndFlush(any());
    }

    @Test
    void rescoreAppliesResultWhenOnlyPriorityChangedUpdatedAtInFlight() {
        LeadRepository leads = mock(LeadRepository.class);
        TestDriveRepository testDrives = mock(TestDriveRepository.class);
        QuotationRepository quotations = mock(QuotationRepository.class);
        LeadScoringClient scoring = mock(LeadScoringClient.class);
        OffsetDateTime t0 = OffsetDateTime.parse("2026-12-20T04:00:00Z");
        Clock clock = Clock.fixed(t0.toInstant(), ZoneOffset.UTC);

        Lead snapshotLead = baseLead(t0);
        Lead priorityUpdatedLead = baseLead(t0);
        priorityUpdatedLead.setPriority(com.mekong.sales.entity.LeadPriority.HIGH);
        ReflectionTestUtils.setField(priorityUpdatedLead, "updatedAt", t0.plusSeconds(10));

        when(leads.findById(LEAD_ID)).thenReturn(Optional.of(snapshotLead));
        when(leads.lockById(LEAD_ID)).thenReturn(Optional.of(priorityUpdatedLead));
        when(leads.saveAndFlush(priorityUpdatedLead)).thenReturn(priorityUpdatedLead);
        when(scoring.scoreLead(any())).thenReturn(
                new LeadScoringResult(LeadScoringResult.Status.SCORED, new BigDecimal("88.50"), AiClassification.HOT, "v2"));

        var service = new LeadRescoringService(leads, testDrives, quotations, scoring, clock, trackingTxManager(null));
        boolean applied = service.rescore(LEAD_ID);

        assertThat(applied).isTrue();
        assertThat(priorityUpdatedLead.getPriority()).isEqualTo(com.mekong.sales.entity.LeadPriority.HIGH);
        assertThat(priorityUpdatedLead.getAiScore()).isEqualByComparingTo("88.50");
        assertThat(priorityUpdatedLead.getAiClassification()).isEqualTo(AiClassification.HOT);
        verify(leads).saveAndFlush(priorityUpdatedLead);
    }

    @Test
    void rescoreDiscardsStaleResultWhenScoringInputChangedInFlightBeforeSecondScoreCommits() {
        LeadRepository leads = mock(LeadRepository.class);
        TestDriveRepository testDrives = mock(TestDriveRepository.class);
        QuotationRepository quotations = mock(QuotationRepository.class);
        LeadScoringClient scoring = mock(LeadScoringClient.class);
        OffsetDateTime t0 = OffsetDateTime.parse("2026-12-20T04:00:00Z");
        Clock clock = Clock.fixed(t0.toInstant(), ZoneOffset.UTC);

        Lead snapshotLead = baseLead(t0);
        Lead budgetChangedLead = baseLead(t0);
        budgetChangedLead.setBudgetMax(new BigDecimal("950000000.00"));
        ReflectionTestUtils.setField(budgetChangedLead, "updatedAt", t0.plusSeconds(10));

        when(leads.findById(LEAD_ID)).thenReturn(Optional.of(snapshotLead));
        when(leads.lockById(LEAD_ID)).thenReturn(Optional.of(budgetChangedLead));
        when(scoring.scoreLead(any())).thenReturn(
                new LeadScoringResult(LeadScoringResult.Status.SCORED, new BigDecimal("88.50"), AiClassification.HOT, "v2"));

        var service = new LeadRescoringService(leads, testDrives, quotations, scoring, clock, trackingTxManager(null));
        boolean applied = service.rescore(LEAD_ID);

        assertThat(applied).isFalse();
        assertThat(budgetChangedLead.getAiScore()).isEqualByComparingTo("42.00");
        assertThat(budgetChangedLead.getAiClassification()).isEqualTo(AiClassification.WARM);
        verify(leads, never()).saveAndFlush(any());
    }

    @Test
    void rescoreRejectsCallInsideActiveTransaction() {
        var service = new LeadRescoringService(
                mock(LeadRepository.class), mock(TestDriveRepository.class), mock(QuotationRepository.class),
                mock(LeadScoringClient.class), Clock.systemUTC(), trackingTxManager(null));
        TransactionSynchronizationManager.setActualTransactionActive(true);
        try {
            assertThatThrownBy(() -> service.rescore(LEAD_ID)).isInstanceOf(IllegalStateException.class);
        } finally {
            TransactionSynchronizationManager.setActualTransactionActive(false);
        }
    }

    @Test
    @SuppressWarnings("unchecked")
    void leadPatchTriggersRescoreOnlyOnBudgetModelOrSourceChangeAndSkipsNoOpOrRollback() {
        LeadRepository leads = mock(LeadRepository.class);
        CustomerRepository customers = mock(CustomerRepository.class);
        CurrentActorProvider actors = mock(CurrentActorProvider.class);
        EntityManager em = mock(EntityManager.class);
        LeadAssignmentRepository assignments = mock(LeadAssignmentRepository.class);
        SalesStaffDirectory salesStaff = mock(SalesStaffDirectory.class);
        CustomerService customerService = mock(CustomerService.class);
        LeadScoringClient scoring = mock(LeadScoringClient.class);
        LeadRescoringService rescorer = mock(LeadRescoringService.class);
        ObjectProvider<LeadRescoringService> provider = mock(ObjectProvider.class);
        when(provider.getIfAvailable()).thenReturn(rescorer);

        OffsetDateTime t0 = OffsetDateTime.parse("2026-12-20T04:00:00Z");
        Clock clock = Clock.fixed(t0.toInstant(), ZoneOffset.UTC);
        Lead lead = baseLead(t0);
        when(actors.current()).thenReturn(new CurrentActor(STAFF_ID, Set.of("CAR_SALES_STAFF")));
        when(leads.lockByIdAndOwner(LEAD_ID, STAFF_ID)).thenReturn(Optional.of(lead));
        when(leads.findByLeadIdAndAssignedSalesStaffId(LEAD_ID, STAFF_ID)).thenReturn(Optional.of(lead));
        when(leads.saveAndFlush(lead)).thenReturn(lead);

        LeadService service = new LeadService(leads, customers, actors, new LeadMapper(), clock, em, assignments,
                new LeadCodeGenerator(leads, em), trackingTxManager(null), salesStaff, customerService, scoring, provider);

        // 1. No-op budget patch -> no rescore
        PatchLeadRequest noop = new PatchLeadRequest();
        noop.setBudgetMin(new BigDecimal("500000000.00"));
        service.patch(LEAD_ID, noop);
        verify(rescorer, never()).rescore(any());

        // 2. Rollback (budgetMin > budgetMax) -> no rescore
        PatchLeadRequest invalid = new PatchLeadRequest();
        invalid.setBudgetMin(new BigDecimal("900000000.00"));
        assertThatThrownBy(() -> service.patch(LEAD_ID, invalid)).isInstanceOf(ResponseStatusException.class);
        verify(rescorer, never()).rescore(any());

        // 3. Actual source change -> rescore triggered once
        PatchLeadRequest sourceChange = new PatchLeadRequest();
        sourceChange.setSource(LeadSource.SHOWROOM_DIRECT);
        when(rescorer.rescore(LEAD_ID)).thenReturn(true);
        service.patch(LEAD_ID, sourceChange);
        verify(rescorer, times(1)).rescore(LEAD_ID);
    }

    @Test
    @SuppressWarnings("unchecked")
    void activityCreationTriggersRescoreOnlyAfterCommitAndSkipsRollback() throws Exception {
        LeadRepository leads = mock(LeadRepository.class);
        LeadActivityRepository activities = mock(LeadActivityRepository.class);
        CurrentActorProvider actors = mock(CurrentActorProvider.class);
        EntityManager em = mock(EntityManager.class);
        LeadRescoringService rescorer = mock(LeadRescoringService.class);
        ObjectProvider<LeadRescoringService> provider = mock(ObjectProvider.class);
        when(provider.getIfAvailable()).thenReturn(rescorer);

        OffsetDateTime t0 = OffsetDateTime.parse("2026-12-20T04:00:00Z");
        Clock clock = Clock.fixed(t0.toInstant(), ZoneOffset.UTC);
        Lead lead = baseLead(t0);
        when(actors.current()).thenReturn(new CurrentActor(STAFF_ID, Set.of("CAR_SALES_STAFF")));
        when(leads.lockByIdAndOwner(LEAD_ID, STAFF_ID)).thenReturn(Optional.of(lead));
        when(activities.saveAndFlush(any())).thenAnswer(inv -> inv.getArgument(0));
        when(activities.latestOccurredAt(LEAD_ID)).thenReturn(t0);

        LeadActivityService service = new LeadActivityService(leads, activities, actors, em, clock,
                new LeadActivityProperties(Duration.ofMinutes(5)), trackingTxManager(null), provider);
        ObjectMapper json = new ObjectMapper();

        // Rollback case: future skew
        CreateLeadActivityRequest future = json.readValue(
                "{\"activityType\":\"CALL\",\"summary\":\"Future call\",\"occurredAt\":\"" + t0.plusHours(1) + "\"}",
                CreateLeadActivityRequest.class);
        assertThatThrownBy(() -> service.create(LEAD_ID, future)).isInstanceOf(LeadActivityException.class);
        verify(rescorer, never()).rescore(any());

        // Commit case
        CreateLeadActivityRequest valid = json.readValue(
                "{\"activityType\":\"CALL\",\"summary\":\"Called buyer\",\"occurredAt\":\"" + t0 + "\"}",
                CreateLeadActivityRequest.class);
        service.create(LEAD_ID, valid);
        verify(rescorer, times(1)).rescore(LEAD_ID);
    }

    @Test
    @SuppressWarnings("unchecked")
    void testDriveCompletionTriggersRescoreAndRejectsReplay() {
        TestDriveRepository appointments = mock(TestDriveRepository.class);
        TestDriveLockRepository locks = mock(TestDriveLockRepository.class);
        LeadRepository leads = mock(LeadRepository.class);
        CustomerRepository customers = mock(CustomerRepository.class);
        CurrentActorProvider actors = mock(CurrentActorProvider.class);
        EntityManager em = mock(EntityManager.class);
        ObjectProvider<VehicleClient> vehicles = mock(ObjectProvider.class);
        ObjectProvider<LeadRescoringService> provider = mock(ObjectProvider.class);
        LeadRescoringService rescorer = mock(LeadRescoringService.class);
        when(provider.getIfAvailable()).thenReturn(rescorer);

        UUID apptId = UUID.randomUUID();
        TestDriveAppointment appt = new TestDriveAppointment();
        ReflectionTestUtils.setField(appt, "id", apptId);
        appt.setLeadId(LEAD_ID);
        appt.setSalesStaffId(STAFF_ID);
        appt.setVin("MR0BA8CD4N0239739");
        appt.setStatus(TestDriveStatus.SCHEDULED);
        appt.setAppointmentDate(OffsetDateTime.parse("2026-12-20T05:00:00Z"));
        appt.setEndAt(OffsetDateTime.parse("2026-12-20T06:00:00Z"));

        when(actors.current()).thenReturn(new CurrentActor(STAFF_ID, Set.of("CAR_SALES_STAFF")));
        when(appointments.lockByIdAndOwner(apptId, STAFF_ID)).thenReturn(Optional.of(appt));
        when(appointments.saveAndFlush(appt)).thenReturn(appt);

        TestDriveService service = new TestDriveService(appointments, locks, leads, customers, actors,
                new TestDriveMapper(), Clock.systemUTC(), new TestDriveProperties(60, 5),
                vehicles, null, null, provider, em, trackingTxManager(null));

        TestDriveStatusRequest completeReq = new TestDriveStatusRequest();
        completeReq.setStatus(TestDriveStatus.COMPLETED);
        service.status(apptId, completeReq);
        verify(rescorer, times(1)).rescore(LEAD_ID);

        // Replay COMPLETED -> COMPLETED fails transition and does not trigger rescore again
        assertThatThrownBy(() -> service.status(apptId, completeReq)).isInstanceOf(TestDriveException.class);
        verify(rescorer, times(1)).rescore(LEAD_ID);
    }

    @Test
    @SuppressWarnings("unchecked")
    void quotationCreationTriggersRescoreOnlyAfterCommitAndSkipsRollback() throws Exception {
        QuotationRepository quotations = mock(QuotationRepository.class);
        LeadRepository leads = mock(LeadRepository.class);
        CurrentActorProvider actors = mock(CurrentActorProvider.class);
        EntityManager em = mock(EntityManager.class);
        ObjectProvider<VehicleClient> vehicles = mock(ObjectProvider.class);
        VehicleClient vehicleClient = mock(VehicleClient.class);
        when(vehicles.getIfAvailable()).thenReturn(vehicleClient);
        when(vehicleClient.findVariantById(13)).thenReturn(Optional.of(
                new VehicleVariantInfo(13, 4, "Camry HEV", "Toyota Camry", "CAMRY", new BigDecimal("1542000000"))));

        ObjectProvider<LeadRescoringService> provider = mock(ObjectProvider.class);
        LeadRescoringService rescorer = mock(LeadRescoringService.class);
        when(provider.getIfAvailable()).thenReturn(rescorer);

        OffsetDateTime t0 = OffsetDateTime.parse("2026-12-20T04:00:00Z");
        Clock clock = Clock.fixed(t0.toInstant(), ZoneOffset.UTC);
        Lead unassigned = baseLead(t0);
        unassigned.setAssignedSalesStaffId(null);
        Lead assigned = baseLead(t0);

        when(actors.current()).thenReturn(new CurrentActor(STAFF_ID, Set.of("SALES_MANAGER")));
        when(leads.findById(LEAD_ID)).thenReturn(Optional.of(unassigned), Optional.of(assigned));
        when(leads.lockById(LEAD_ID)).thenReturn(Optional.of(assigned));
        when(quotations.maxCodeSuffix(any())).thenReturn(0);
        when(quotations.saveAndFlush(any(SalesQuotation.class))).thenAnswer(inv -> {
            SalesQuotation q = inv.getArgument(0);
            ReflectionTestUtils.setField(q, "id", UUID.randomUUID());
            return q;
        });

        QuotationCodeGenerator codes = mock(QuotationCodeGenerator.class);
        when(codes.nextCode(2026)).thenReturn("BG-2026-0001");
        QuotationService service = new QuotationService(quotations, leads, actors, new QuotationMapper(),
                new QuotationPricingPolicy(new QuotationProperties(BigDecimal.ZERO)), clock, em, vehicles,
                codes,
                trackingTxManager(null), mock(PromotionRepository.class), new PromotionEligibilityPolicy(),
                new PromotionPricingPolicy(), new ObjectMapper(), provider);

        CreateQuotationRequest req = new ObjectMapper().readValue("""
                {
                  "leadId":"%s",
                  "variantId":13,
                  "basePrice":1542000000.00,
                  "discountAmount":0,
                  "registrationFeeEstimated":0,
                  "insuranceEstimated":0,
                  "accessoriesAmount":0,
                  "validUntil":"%s"
                }
                """.formatted(LEAD_ID, t0.plusDays(7)), CreateQuotationRequest.class);

        // Rollback case: unassigned lead
        assertThatThrownBy(() -> service.create(req)).isInstanceOf(QuotationException.class);
        verify(rescorer, never()).rescore(any());

        // Commit case
        service.create(req);
        verify(rescorer, times(1)).rescore(LEAD_ID);
    }

    @Test
    void rescoreSendsNullForMissingContactAndMissingOrPastFollowUpDates() {
        LeadRepository leads = mock(LeadRepository.class);
        TestDriveRepository testDrives = mock(TestDriveRepository.class);
        QuotationRepository quotations = mock(QuotationRepository.class);
        LeadScoringClient scoring = mock(LeadScoringClient.class);
        OffsetDateTime t0 = OffsetDateTime.parse("2026-12-20T04:00:00Z");
        Clock clock = Clock.fixed(t0.toInstant(), ZoneOffset.UTC);

        Lead noDates = baseLead(t0);
        noDates.setLastContactDate(null);
        noDates.setNextFollowUpDate(null);

        Lead pastFollowUp = baseLead(t0);
        pastFollowUp.setLastContactDate(t0.minusDays(5));
        pastFollowUp.setNextFollowUpDate(t0.minusDays(2));

        when(leads.findById(LEAD_ID)).thenReturn(Optional.of(noDates), Optional.of(pastFollowUp));
        when(leads.lockById(LEAD_ID)).thenReturn(Optional.of(noDates), Optional.of(pastFollowUp));
        when(leads.saveAndFlush(any())).thenAnswer(inv -> inv.getArgument(0));

        var captured = new java.util.ArrayList<LeadScoringInput>();
        when(scoring.scoreLead(any())).thenAnswer(inv -> {
            captured.add(inv.getArgument(0));
            return new LeadScoringResult(LeadScoringResult.Status.SCORED, new BigDecimal("55.00"), AiClassification.WARM, "rf-clean-v2");
        });

        var service = new LeadRescoringService(leads, testDrives, quotations, scoring, clock, trackingTxManager(null));
        assertThat(service.rescore(LEAD_ID)).isTrue();
        assertThat(service.rescore(LEAD_ID)).isTrue();

        assertThat(captured).hasSize(2);
        assertThat(captured.get(0).daysSinceLastContact()).isNull();
        assertThat(captured.get(0).daysToNextFollowUp()).isNull();
        assertThat(captured.get(1).daysSinceLastContact()).isEqualTo(5L);
        assertThat(captured.get(1).daysToNextFollowUp()).isNull();
    }

    @Test
    void leadScoringClientScoreLeadSendsV2PayloadWithSavedUuidFacebookAndNullableFields() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://ai-service:8000");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        LeadScoringClient client = new LeadScoringClient(builder.build(), true, List.of(1));

        server.expect(requestTo("http://ai-service:8000/api/ai/lead-score"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(jsonPath("$.lead_id").value(LEAD_ID.toString()))
                .andExpect(jsonPath("$.source").value("FACEBOOK"))
                .andExpect(jsonPath("$.days_since_last_contact").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.days_to_next_follow_up").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.lead_age_days").value(10))
                .andExpect(jsonPath("$.has_test_drive").value(1))
                .andExpect(jsonPath("$.has_quotation").value(1))
                .andExpect(jsonPath("$.lead_status").doesNotExist())
                .andExpect(jsonPath("$.ai_score").doesNotExist())
                .andExpect(jsonPath("$.ai_classification").doesNotExist())
                .andExpect(jsonPath("$.budget_ratio").doesNotExist())
                .andExpect(jsonPath("$.is_recent_contact").doesNotExist())
                .andExpect(jsonPath("$.is_follow_up_soon").doesNotExist())
                .andRespond(withSuccess("""
                        {"lead_id":"%s","probability":0.84,"level":"HOT","model_version":"rf-clean-v2"}
                        """.formatted(LEAD_ID), MediaType.APPLICATION_JSON));

        LeadScoringResult result = client.scoreLead(new LeadScoringInput(
                LEAD_ID, LeadSource.FACEBOOK, 1,
                null, new BigDecimal("800000000.00"),
                null, 10L, null, true, true));

        assertThat(result.status()).isEqualTo(LeadScoringResult.Status.SCORED);
        assertThat(result.score()).isEqualByComparingTo("84.00");
        assertThat(result.temperature()).isEqualTo(AiClassification.HOT);
        assertThat(result.modelVersion()).isEqualTo("rf-clean-v2");
        server.verify();
    }
}
