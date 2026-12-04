package com.mekong.sales;

import com.mekong.sales.dto.request.*;
import com.mekong.sales.entity.*;
import com.mekong.sales.exception.*;
import com.mekong.sales.mapper.LeadMapper;
import com.mekong.sales.repository.*;
import com.mekong.sales.security.*;
import com.mekong.sales.service.*;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.*;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.any;

class LeadServiceTest {
    private final LeadRepository leads = mock(LeadRepository.class);
    private final CustomerRepository customers = mock(CustomerRepository.class);
    private final CurrentActorProvider actors = mock(CurrentActorProvider.class);
    private final java.time.Clock clock = java.time.Clock.fixed(java.time.Instant.parse("2026-11-21T10:00:00.123456Z"), java.time.ZoneOffset.UTC);
    private final jakarta.persistence.EntityManager entityManager = mock(jakarta.persistence.EntityManager.class);
    private final LeadAssignmentRepository assignments = mock(LeadAssignmentRepository.class);
    private final jakarta.persistence.Query lockQuery = mock(jakarta.persistence.Query.class);
    private final LeadCodeGenerator codes = new LeadCodeGenerator(leads, entityManager);
    private final org.springframework.transaction.PlatformTransactionManager transactions =
            mock(org.springframework.transaction.PlatformTransactionManager.class);
    private final LeadService service = new LeadService(leads, customers, actors, new LeadMapper(), clock,
            entityManager, assignments, codes, transactions);
    private final UUID owner = UUID.randomUUID(), id = UUID.randomUUID(), customerId = UUID.randomUUID();
    private final OffsetDateTime old = OffsetDateTime.parse("2026-01-01T00:00:00Z");
    private Lead lead;
    @BeforeEach void setup() {
        when(actors.current()).thenReturn(new CurrentActor(owner, Set.of("CAR_SALES_STAFF")));
        lead = new Lead(); lead.setAssignedSalesStaffId(owner); lead.setCustomerId(customerId);
        org.springframework.test.util.ReflectionTestUtils.setField(lead, "leadId", id);
        lead.setSource(LeadSource.WEB_PORTAL); lead.setInterestedModelId(1); lead.setStatus(LeadStatus.NEW);
        lead.setAiScore(new BigDecimal("0.00")); lead.setAiClassification(AiClassification.COLD);
        lead.setLeadCode("LEAD-2026-0001");
        org.springframework.test.util.ReflectionTestUtils.setField(lead, "updatedAt", old);
        when(entityManager.createNativeQuery("SELECT pg_advisory_xact_lock(:key)")).thenReturn(lockQuery);
        when(lockQuery.setParameter(eq("key"), anyLong())).thenReturn(lockQuery);
        when(lockQuery.getSingleResult()).thenReturn(null);
        when(leads.maxLeadCodeSuffix("^LEAD-2026-[0-9]{4}$")).thenReturn(1000);
        when(transactions.getTransaction(any())).thenAnswer(
                invocation -> new org.springframework.transaction.support.SimpleTransactionStatus());
        when(leads.lockByIdAndOwner(id, owner)).thenReturn(Optional.of(lead));
        when(leads.findByLeadIdAndAssignedSalesStaffId(id, owner)).thenReturn(Optional.of(lead));
        var customer = new Customer();
        org.springframework.test.util.ReflectionTestUtils.setField(customer, "customerId", customerId);
        customer.setFullName("TEST-P3 Customer"); customer.setPhone("0999300001");
        when(customers.findById(customerId)).thenReturn(Optional.of(customer));
        doAnswer(invocation -> {
            org.springframework.test.util.ReflectionTestUtils.setField(invocation.getArgument(0, Lead.class), "updatedAt",
                    OffsetDateTime.parse("2026-11-21T10:00:00.123456Z"));
            return null;
        }).when(entityManager).refresh(any(Lead.class));
        when(leads.saveAndFlush(any())).thenAnswer(i -> i.getArgument(0));
    }
    private CreateLeadRequest request() {
        var request = new CreateLeadRequest(); request.setCustomerId(customerId.toString());
        request.setInterestedModelId(1); request.setSource(LeadSource.WEB_PORTAL); return request;
    }
    @Test void staffCreatesSelfAssignedLeadWithTemporaryAiDefaults() {
        var response = service.create(request());
        assertThat(response.assignedSalesStaffId()).isEqualTo(owner);
        assertThat(response.score()).isEqualByComparingTo("0");
        assertThat(response.temperature()).isEqualTo(AiClassification.COLD);
        assertThat(response.status()).isEqualTo(LeadStatus.NEW);
        var invalid = request(); invalid.setAssignedSalesStaffId(null);
        assertThatThrownBy(() -> service.create(invalid)).isInstanceOf(org.springframework.web.server.ResponseStatusException.class);
    }
    @Test void managerCanCreateUnassignedOrAssignedAndDoesNotModifyCustomer() {
        when(actors.current()).thenReturn(new CurrentActor(UUID.randomUUID(), Set.of("SALES_MANAGER")));
        var unassigned = service.create(request());
        assertThat(unassigned.assignedSalesStaffId()).isNull();
        assertThat(unassigned.contactFullName()).isEqualTo("TEST-P3 Customer");
        assertThat(unassigned.contactPhone()).isEqualTo("0999300001");
        var request = request(); request.setAssignedSalesStaffId(owner.toString());
        assertThat(service.create(request).assignedSalesStaffId()).isEqualTo(owner);
        verify(customers, never()).save(any());
        when(customers.findById(customerId)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.create(request)).isInstanceOf(CustomerNotFoundException.class);
    }
    @Test void emptyAndIdenticalPatchPreserveUpdatedAtAndNeverFlush() {
        assertThat(service.patch(id, new PatchLeadRequest()).updatedAt()).isEqualTo(old);
        var request = new PatchLeadRequest(); request.setInterestedModelId(1); request.setSource(LeadSource.WEB_PORTAL);
        request.setLastContactDate(null); request.setNextFollowUpDate(null);
        assertThat(service.patch(id, request).updatedAt()).isEqualTo(old);
        verify(leads, never()).saveAndFlush(any());
    }
    @Test void sameInstantWithDifferentOffsetIsNotAChange() {
        lead.setLastContactDate(old);
        var request = new PatchLeadRequest(); request.setLastContactDate(old.withOffsetSameInstant(java.time.ZoneOffset.ofHours(7)));
        assertThat(service.patch(id, request).updatedAt()).isEqualTo(old);
        verify(leads, never()).saveAndFlush(any());
    }
    @Test void changedPatchUpdatesTimestampAndExplicitNullClearsDate() {
        lead.setNextFollowUpDate(old);
        var request = new PatchLeadRequest(); request.setNextFollowUpDate(null); request.setInterestedModelId(2);
        var result = service.patch(id, request);
        assertThat(result.updatedAt()).isAfter(old); assertThat(result.nextFollowUpDate()).isNull();
        assertThat(result.interestedModelId()).isEqualTo(2); verify(leads).saveAndFlush(lead);
    }
    @Test void successfulStatusUpdatesTimestampAndInvalidStatusNeverFlushes() {
        var request = new LeadStatusRequest(); request.setStatus(LeadStatus.TEST_DRIVEN);
        assertThat(service.status(id, request).updatedAt()).isAfter(old);
        reset(leads); when(leads.lockByIdAndOwner(id, owner)).thenReturn(Optional.of(lead));
        request.setStatus(LeadStatus.CONTACTED);
        assertThatThrownBy(() -> service.status(id, request)).isInstanceOf(LeadStatusException.class);
        verify(leads, never()).saveAndFlush(any());
    }
    @Test void customerConversionRequiresWonAndRecordsActorOnlyOnce() {
        assertThatThrownBy(() -> service.convertToCustomer(id)).isInstanceOfSatisfying(
                LeadConversionException.class, exception -> assertThat(exception.getCode()).isEqualTo("LEAD_NOT_WON"));
        lead.setStatus(LeadStatus.WON);

        var converted = service.convertToCustomer(id);
        assertThat(converted.customerConvertedAt()).isEqualTo(OffsetDateTime.parse("2026-11-21T10:00:00.123456Z"));
        assertThat(converted.customerConvertedBy()).isEqualTo(owner);
        assertThat(converted.customerId()).isEqualTo(customerId);
        service.convertToCustomer(id);
        verify(leads, times(1)).saveAndFlush(lead);

        lead.setCustomerId(null);
        lead.setCustomerConvertedAt(null);
        assertThatThrownBy(() -> service.convertToCustomer(id)).isInstanceOfSatisfying(
                LeadConversionException.class, exception -> assertThat(exception.getCode()).isEqualTo("LEAD_WITHOUT_CUSTOMER"));
    }
    @Test void ownershipIsPartOfBothReadAndLockedQueries() {
        UUID other = UUID.randomUUID();
        assertThatThrownBy(() -> service.get(other)).isInstanceOf(LeadNotFoundException.class);
        assertThatThrownBy(() -> service.patch(other, new PatchLeadRequest())).isInstanceOf(LeadNotFoundException.class);
        var status = new LeadStatusRequest(); status.setStatus(LeadStatus.CONTACTED);
        assertThatThrownBy(() -> service.status(other, status)).isInstanceOf(LeadNotFoundException.class);
        verify(leads).findByLeadIdAndAssignedSalesStaffId(other, owner);
        verify(leads, times(2)).lockByIdAndOwner(other, owner);
        verify(leads, never()).lockById(any()); verify(leads, never()).findById(any());
    }
    @Test void managerUsesUnrestrictedLockAndStaffCannotSupplyOwnerFilter() {
        var request = new LeadListRequest(); request.setAssignedSalesStaffId(owner.toString());
        assertThatThrownBy(() -> service.list(request)).isInstanceOf(org.springframework.security.access.AccessDeniedException.class);
        when(actors.current()).thenReturn(new CurrentActor(owner, Set.of("SALES_MANAGER", "CAR_SALES_STAFF")));
        when(leads.lockById(id)).thenReturn(Optional.of(lead));
        service.patch(id, new PatchLeadRequest()); verify(leads).lockById(id);
    }
    @Test void legacyNullCustomerIsReturnedAndListBatchesSummaries() {
        lead.setCustomerId(null);
        assertThat(service.get(id).customer()).isNull();
        when(leads.findAll(org.mockito.ArgumentMatchers.<org.springframework.data.jpa.domain.Specification<Lead>>any(), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(lead), PageRequest.of(0, 20), 1));
        assertThat(service.list(new LeadListRequest()).data().getFirst().customer()).isNull();
        verify(customers, never()).findAllById(any());
        lead.setCustomerId(customerId);
        var summary = customers.findById(customerId).orElseThrow();
        when(customers.findAllById(Set.of(customerId))).thenReturn(List.of(summary));
        assertThat(service.list(new LeadListRequest()).data().getFirst().customer().fullName()).isEqualTo("TEST-P3 Customer");
        verify(customers).findAllById(Set.of(customerId));
    }
    @Test void allStatusPairsFollowPolicyIncludingTerminalStates() {
        var progress = List.of(LeadStatus.NEW, LeadStatus.CONTACTED, LeadStatus.TEST_DRIVEN, LeadStatus.NEGOTIATING);
        for (LeadStatus from : LeadStatus.values()) for (LeadStatus to : LeadStatus.values()) {
            boolean allowed = progress.contains(from) && (to == LeadStatus.LOST || progress.indexOf(to) > progress.indexOf(from));
            if (to == LeadStatus.WON) {
                if (from == LeadStatus.NEGOTIATING) {
                    assertThatCode(() -> LeadStatusPolicy.check(from, to)).doesNotThrowAnyException();
                } else {
                    assertThatThrownBy(() -> LeadStatusPolicy.check(from, to)).isInstanceOfSatisfying(LeadStatusException.class,
                            e -> assertThat(e.getCode()).isEqualTo("LEAD_STATUS_NOT_ALLOWED"));
                }
            } else if (allowed) assertThatCode(() -> LeadStatusPolicy.check(from, to)).doesNotThrowAnyException();
            else assertThatThrownBy(() -> LeadStatusPolicy.check(from, to)).isInstanceOfSatisfying(LeadStatusException.class,
                    e -> { assertThat(e.getCode()).isEqualTo("LEAD_STATUS_TRANSITION_INVALID");
                        assertThat(e.getFrom()).isEqualTo(from); assertThat(e.getTo()).isEqualTo(to); });
        }
    }
    @Test void assignmentChangesOwnerAndRecordsHistoryUnderLockBeforeRefresh() {
        when(leads.lockById(id)).thenReturn(Optional.of(lead));
        java.time.Instant dbAssignedAt = java.time.Instant.parse("2026-11-21T10:00:05.123456Z");
        when(assignments.nextAssignedAt(id)).thenReturn(dbAssignedAt);
        org.springframework.test.util.ReflectionTestUtils.setField(lead, "createdAt", old);
        var request = new LeadAssignmentRequest(); UUID nextOwner = UUID.randomUUID();
        request.setAssignedSalesStaffId(nextOwner.toString());
        var response = service.assignment(id, request);
        assertThat(response.assignedSalesStaffId()).isEqualTo(nextOwner);
        assertThat(response.updatedAt()).isEqualTo(OffsetDateTime.parse("2026-11-21T10:00:00.123456Z"));
        assertThat(response.createdAt()).isEqualTo(old);
        var saved = org.mockito.ArgumentCaptor.forClass(LeadAssignment.class);
        var order = inOrder(leads, assignments, entityManager);
        order.verify(leads).lockById(id);
        order.verify(assignments).nextAssignedAt(id);
        order.verify(assignments).save(saved.capture());
        order.verify(leads).saveAndFlush(lead);
        order.verify(entityManager).refresh(lead);
        assertThat(saved.getValue().getFromSalesStaffId()).isEqualTo(owner);
        assertThat(saved.getValue().getToSalesStaffId()).isEqualTo(response.assignedSalesStaffId());
        assertThat(saved.getValue().getAssignedAt()).isEqualTo(OffsetDateTime.ofInstant(dbAssignedAt, java.time.ZoneOffset.UTC));
    }
    @Test void sameOwnerAssignmentDoesNotFlushOrChangeTimestamp() {
        when(leads.lockById(id)).thenReturn(Optional.of(lead));
        var request = new LeadAssignmentRequest(); request.setAssignedSalesStaffId(owner.toString());
        assertThat(service.assignment(id, request).updatedAt()).isEqualTo(old);
        verify(assignments, never()).nextAssignedAt(any());
        verify(assignments, never()).save(any());
        verify(leads, never()).saveAndFlush(any());
    }
    @Test void assignmentUsesDbAssignedAtAfterLockAndRollsBackAtomicallyOnFailure() throws NoSuchMethodException {
        assertThat(LeadService.class.getMethod("assignment", UUID.class, LeadAssignmentRequest.class)
                .isAnnotationPresent(org.springframework.transaction.annotation.Transactional.class)).isTrue();
        when(leads.lockById(id)).thenReturn(Optional.of(lead));
        java.time.Instant t1 = java.time.Instant.parse("2026-11-21T10:00:05.000001Z");
        java.time.Instant t2 = java.time.Instant.parse("2026-11-21T10:00:05.000002Z");
        when(assignments.nextAssignedAt(id)).thenReturn(t1, t2);
        UUID staffB = UUID.randomUUID(), staffC = UUID.randomUUID();
        var req1 = new LeadAssignmentRequest(); req1.setAssignedSalesStaffId(staffB.toString());
        var req2 = new LeadAssignmentRequest(); req2.setAssignedSalesStaffId(staffC.toString());
        service.assignment(id, req1);
        service.assignment(id, req2);
        var saved = org.mockito.ArgumentCaptor.forClass(LeadAssignment.class);
        verify(assignments, times(2)).save(saved.capture());
        assertThat(saved.getAllValues().get(0).getAssignedAt().toInstant()).isEqualTo(t1);
        assertThat(saved.getAllValues().get(1).getAssignedAt().toInstant()).isAfter(saved.getAllValues().get(0).getAssignedAt().toInstant());

        when(leads.saveAndFlush(lead)).thenThrow(new org.springframework.dao.DataIntegrityViolationException("simulated"));
        var reqFail = new LeadAssignmentRequest(); reqFail.setAssignedSalesStaffId(UUID.randomUUID().toString());
        assertThatThrownBy(() -> service.assignment(id, reqFail))
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
    }
    @Test void terminalAssignmentIsRejectedEvenForSameOwnerAndMissingIsNotFound() {
        when(leads.lockById(id)).thenReturn(Optional.of(lead));
        var request = new LeadAssignmentRequest(); request.setAssignedSalesStaffId(owner.toString());
        for (LeadStatus terminal : List.of(LeadStatus.WON, LeadStatus.LOST)) {
            lead.setStatus(terminal);
            assertThatThrownBy(() -> service.assignment(id, request)).isInstanceOfSatisfying(
                    LeadAssignmentNotAllowedException.class, e -> assertThat(e.getStatus()).isEqualTo(terminal));
        }
        assertThatThrownBy(() -> service.assignment(UUID.randomUUID(), request)).isInstanceOf(LeadNotFoundException.class);
        verify(leads, never()).saveAndFlush(any());
    }
    @Test void ordinaryPatchAndStatusNeverChangeOwner() {
        var patch = new PatchLeadRequest(); patch.setSource(LeadSource.EVENT);
        assertThat(service.patch(id, patch).assignedSalesStaffId()).isEqualTo(owner);
        var status = new LeadStatusRequest(); status.setStatus(LeadStatus.CONTACTED);
        assertThat(service.status(id, status).assignedSalesStaffId()).isEqualTo(owner);
    }
    @Test @SuppressWarnings("unchecked")
    void listCapturesOneUntruncatedCutoffFromClock() {
        var countingClock = mock(java.time.Clock.class);
        when(countingClock.instant()).thenReturn(clock.instant()); when(countingClock.getZone()).thenReturn(java.time.ZoneOffset.UTC);
        var timed = new LeadService(leads, customers, actors, new LeadMapper(), countingClock, entityManager,
                assignments, codes, transactions);
        when(leads.findAll(org.mockito.ArgumentMatchers.<org.springframework.data.jpa.domain.Specification<Lead>>any(), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(), PageRequest.of(0, 20), 0));
        var request = new LeadListRequest(); request.setOverdue("true"); timed.list(request);
        verify(countingClock, times(1)).instant();
        var spec = org.mockito.ArgumentCaptor.forClass(org.springframework.data.jpa.domain.Specification.class);
        verify(leads).findAll(spec.capture(), any(Pageable.class));
        jakarta.persistence.criteria.Root<Lead> root = mock(jakarta.persistence.criteria.Root.class);
        jakarta.persistence.criteria.Path<OffsetDateTime> due = mock(jakarta.persistence.criteria.Path.class);
        jakarta.persistence.criteria.Path<Object> state = mock(jakarta.persistence.criteria.Path.class);
        var builder = mock(jakarta.persistence.criteria.CriteriaBuilder.class);
        when(root.<OffsetDateTime>get("nextFollowUpDate")).thenReturn(due); when(root.get("status")).thenReturn(state);
        spec.getValue().toPredicate(root, null, builder);
        verify(builder).lessThan(due, OffsetDateTime.parse("2026-11-21T10:00:00.123456Z"));
    }

    @Test void createGeneratesUtcYearLeadCodeRetries23505AndPatchPreservesCode() {
        var response = service.create(request());
        assertThat(response.leadCode()).isEqualTo("LEAD-2026-1001");

        // UTC year boundary: 2027-01-01T06:59:59+07:00 is still 2026-12-31T23:59:59Z
        var boundaryClock = java.time.Clock.fixed(java.time.Instant.parse("2026-12-31T23:59:59Z"),
                java.time.ZoneOffset.ofHours(7));
        var boundaryService = new LeadService(leads, customers, actors, new LeadMapper(), boundaryClock,
                entityManager, assignments, codes, transactions);
        assertThat(boundaryService.create(request()).leadCode()).isEqualTo("LEAD-2026-1001");

        // Retry on 23505 leads_lead_code_key, creating a fresh Lead entity per attempt
        var uniqueConflict = new org.hibernate.exception.ConstraintViolationException(
                "duplicate", new java.sql.SQLException("duplicate", "23505"), "leads_lead_code_key");
        var seenEntities = new ArrayList<Lead>();
        when(leads.saveAndFlush(any())).thenAnswer(invocation -> {
            Lead entity = invocation.getArgument(0);
            seenEntities.add(entity);
            if (seenEntities.size() == 1) {
                throw new org.springframework.dao.DataIntegrityViolationException("dup", uniqueConflict);
            }
            return entity;
        });
        var retried = service.create(request());
        assertThat(retried.leadCode()).isEqualTo("LEAD-2026-1002");
        assertThat(seenEntities).hasSize(2);
        assertThat(seenEntities.get(0)).isNotSameAs(seenEntities.get(1));
        verify(transactions, times(1)).rollback(any());

        // Exhausting 5 retries throws 503 LeadCodeGenerationException
        doThrow(new org.springframework.dao.DataIntegrityViolationException("dup", uniqueConflict))
                .when(leads).saveAndFlush(any());
        assertThatThrownBy(() -> service.create(request())).isInstanceOf(LeadCodeGenerationException.class);

        // Non-lead_code constraint does not retry
        clearInvocations(leads, transactions);
        var otherConflict = new org.hibernate.exception.ConstraintViolationException(
                "other", new java.sql.SQLException("other", "23505"), "leads_other_key");
        doThrow(new org.springframework.dao.DataIntegrityViolationException("other", otherConflict))
                .when(leads).saveAndFlush(any());
        assertThatThrownBy(() -> service.create(request()))
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
        verify(leads, times(1)).saveAndFlush(any());
        verify(transactions, times(1)).rollback(any());

        // PATCH and no-op preserve leadCode
        doAnswer(i -> i.getArgument(0)).when(leads).saveAndFlush(any());
        assertThat(service.patch(id, new PatchLeadRequest()).leadCode()).isEqualTo("LEAD-2026-0001");
        var patch = new PatchLeadRequest();
        patch.setSource(LeadSource.EVENT);
        assertThat(service.patch(id, patch).leadCode()).isEqualTo("LEAD-2026-0001");
    }

    @Test void createUsesRequiresNewReadCommittedWriteTxAndPropagationNever() throws NoSuchMethodException {
        var txAnnotation = LeadService.class.getMethod("create", CreateLeadRequest.class)
                .getAnnotation(org.springframework.transaction.annotation.Transactional.class);
        assertThat(txAnnotation).isNotNull();
        assertThat(txAnnotation.propagation()).isEqualTo(org.springframework.transaction.annotation.Propagation.NEVER);

        service.create(request());
        var defCaptor = org.mockito.ArgumentCaptor.forClass(org.springframework.transaction.TransactionDefinition.class);
        verify(transactions, atLeastOnce()).getTransaction(defCaptor.capture());
        var def = defCaptor.getValue();
        assertThat(def.getPropagationBehavior())
                .isEqualTo(org.springframework.transaction.TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        assertThat(def.getIsolationLevel())
                .isEqualTo(org.springframework.transaction.TransactionDefinition.ISOLATION_READ_COMMITTED);
        assertThat(def.isReadOnly()).isFalse();
    }

    @Test void standaloneLeadSavesContactWithoutCreatingCustomerAndLegacyFallbackIsReadOnly() {
        var standalone = new CreateLeadRequest();
        standalone.setInterestedModelId(1);
        standalone.setSource(LeadSource.HOTLINE);
        standalone.setContactFullName("  Nguyen Van A ");
        standalone.setContactPhone("0912345678");
        standalone.setContactEmail("A@Example.COM ");

        var res = service.create(standalone);
        assertThat(res.customerId()).isNull();
        assertThat(res.customer()).isNull();
        assertThat(res.contactFullName()).isEqualTo("Nguyen Van A");
        assertThat(res.contactPhone()).isEqualTo("0912345678");
        assertThat(res.contactEmail()).isEqualTo("a@example.com");
        verify(customers, never()).findById(any());
        verify(customers, never()).save(any());

        // Legacy customer-linked lead without contact snapshot falls back to Customer for display only
        clearInvocations(leads);
        lead.setCustomerId(customerId);
        lead.setContactFullName(null);
        lead.setContactPhone(null);
        lead.setContactEmail(null);
        var legacyCustomerRes = service.get(id);
        assertThat(legacyCustomerRes.contactFullName()).isEqualTo("TEST-P3 Customer");
        assertThat(legacyCustomerRes.contactPhone()).isEqualTo("0999300001");
        verify(leads, never()).saveAndFlush(any());

        // Legacy null customerId & null contact stays null
        lead.setCustomerId(null);
        var legacyNullRes = service.get(id);
        assertThat(legacyNullRes.customer()).isNull();
        assertThat(legacyNullRes.contactFullName()).isNull();
        assertThat(legacyNullRes.contactPhone()).isNull();
        assertThat(legacyNullRes.contactEmail()).isNull();
    }

    @Test void staffBlockedFromUnassignedOnlyAndAssignmentHistoryEnforcesOwnership() {
        var listReq = new LeadListRequest();
        listReq.setUnassignedOnly("true");
        assertThatThrownBy(() -> service.list(listReq))
                .isInstanceOf(org.springframework.security.access.AccessDeniedException.class);

        UUID otherLeadId = UUID.randomUUID();
        when(leads.findByLeadIdAndAssignedSalesStaffId(otherLeadId, owner)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.listAssignments(otherLeadId, new LeadAssignmentListRequest()))
                .isInstanceOf(LeadNotFoundException.class);

        var a1 = new LeadAssignment(id, null, owner, UUID.randomUUID(), "initial");
        org.springframework.test.util.ReflectionTestUtils.setField(a1, "assignmentId", UUID.randomUUID());
        org.springframework.test.util.ReflectionTestUtils.setField(a1, "assignedAt", OffsetDateTime.parse("2026-12-02T10:00:00Z"));
        when(assignments.findByLeadId(eq(id), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(a1), PageRequest.of(0, 20), 1));
        var hist = service.listAssignments(id, new LeadAssignmentListRequest());
        assertThat(hist.data()).hasSize(1);
        assertThat(hist.data().getFirst().fromSalesStaffId()).isNull();
        assertThat(hist.data().getFirst().toSalesStaffId()).isEqualTo(owner);
        assertThat(hist.data().getFirst().reason()).isEqualTo("initial");
    }
}
