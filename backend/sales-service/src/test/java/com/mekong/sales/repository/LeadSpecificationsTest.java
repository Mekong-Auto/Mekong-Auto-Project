package com.mekong.sales.repository;

import com.mekong.sales.dto.request.LeadListRequest;
import com.mekong.sales.entity.*;
import jakarta.persistence.criteria.*;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import static org.mockito.Mockito.*;

class LeadSpecificationsTest {
    @Test @SuppressWarnings("unchecked")
    void overdueAddsStrictCutoffNotNullAndTerminalExclusionAlongsideOwner() {
        Root<Lead> root = mock(Root.class); CriteriaBuilder builder = mock(CriteriaBuilder.class);
        Path<java.time.OffsetDateTime> due = mock(Path.class); Path<Object> state = mock(Path.class);
        Predicate terminal = mock(Predicate.class);
        when(root.<java.time.OffsetDateTime>get("nextFollowUpDate")).thenReturn(due);
        when(root.get("status")).thenReturn(state); when(state.in(LeadStatus.WON, LeadStatus.LOST)).thenReturn(terminal);
        var request = new LeadListRequest(); request.setOverdue("true");
        var cutoff = java.time.OffsetDateTime.parse("2026-11-21T10:00:00.123456Z"); UUID owner = UUID.randomUUID();
        LeadSpecifications.filter(request, owner, cutoff).toPredicate(root, null, builder);
        verify(builder).isNotNull(due); verify(builder).lessThan(due, cutoff); verify(builder).not(terminal);
        verify(root).get("assignedSalesStaffId");
    }
    @Test @SuppressWarnings("unchecked")
    void absentOrFalseOverdueDoesNotFilterDates() {
        Root<Lead> root = mock(Root.class); CriteriaBuilder builder = mock(CriteriaBuilder.class);
        var request = new LeadListRequest();
        LeadSpecifications.filter(request, null, java.time.OffsetDateTime.now()).toPredicate(root, null, builder);
        request.setOverdue("false");
        LeadSpecifications.filter(request, null, java.time.OffsetDateTime.now()).toPredicate(root, null, builder);
        verify(root, never()).get("nextFollowUpDate");
    }
    @Test @SuppressWarnings("unchecked")
    void forcedOwnerCannotBeOverriddenAndAllFiltersAreApplied() {
        Root<Lead> root = mock(Root.class); CriteriaQuery<?> query = mock(CriteriaQuery.class);
        CriteriaBuilder builder = mock(CriteriaBuilder.class); Path<Object> ownerPath = mock(Path.class);
        Path<Object> scoringStatusPath = mock(Path.class);
        when(root.get("assignedSalesStaffId")).thenReturn(ownerPath);
        when(root.get("aiScoringStatus")).thenReturn(scoringStatusPath);
        var request = new LeadListRequest(); UUID owner = UUID.randomUUID(), supplied = UUID.randomUUID();
        request.setAssignedSalesStaffId(supplied.toString()); request.setStatus(LeadStatus.NEW);
        request.setSource(LeadSource.FACEBOOK); request.setAiClassification(AiClassification.COLD);
        request.setCustomerId(UUID.randomUUID().toString());
        LeadSpecifications.filter(request, owner, java.time.OffsetDateTime.now(java.time.ZoneOffset.UTC)).toPredicate(root, query, builder);
        verify(builder).equal(ownerPath, owner); verify(builder, never()).equal(ownerPath, supplied);
        verify(root).get("status"); verify(root).get("source"); verify(root).get("aiClassification");
        verify(builder).equal(scoringStatusPath, "SCORED");
        verify(root).get("customerId");
    }
    @Test @SuppressWarnings("unchecked")
    void searchUsesCustomerSubqueryAndEscapesWildcards() {
        Root<Lead> root = mock(Root.class); CriteriaQuery<?> query = mock(CriteriaQuery.class);
        CriteriaBuilder builder = mock(CriteriaBuilder.class); Subquery<UUID> subquery = mock(Subquery.class);
        Root<Customer> customer = mock(Root.class); Path<Object> customerId = mock(Path.class);
        Expression<String> lowered = mock(Expression.class);
        when(query.subquery(UUID.class)).thenReturn(subquery); when(subquery.from(Customer.class)).thenReturn(customer);
        when(subquery.select(any())).thenReturn(subquery); when(root.get("customerId")).thenReturn(customerId);
        when(builder.lower(any())).thenReturn(lowered);
        var request = new LeadListRequest(); request.setQ(" TEST-P3%_\\ ");
        LeadSpecifications.filter(request, null, java.time.OffsetDateTime.now(java.time.ZoneOffset.UTC)).toPredicate(root, query, builder);
        verify(builder, times(4)).like(lowered, "%test-p3\\%\\_\\\\%", '\\');
        verify(customer).get("fullName"); verify(customer).get("phone"); verify(customerId).in(subquery);
        verify(root).get("contactFullName"); verify(root).get("contactPhone");
    }

    @Test @SuppressWarnings("unchecked")
    void unassignedOnlyFiltersNullOrNotNullOwner() {
        Root<Lead> root = mock(Root.class); CriteriaBuilder builder = mock(CriteriaBuilder.class);
        Path<Object> ownerPath = mock(Path.class);
        when(root.get("assignedSalesStaffId")).thenReturn(ownerPath);

        var reqTrue = new LeadListRequest();
        reqTrue.setUnassignedOnly("true");
        LeadSpecifications.filter(reqTrue, null, java.time.OffsetDateTime.now()).toPredicate(root, null, builder);
        verify(builder).isNull(ownerPath);

        var reqFalse = new LeadListRequest();
        reqFalse.setUnassignedOnly("false");
        LeadSpecifications.filter(reqFalse, null, java.time.OffsetDateTime.now()).toPredicate(root, null, builder);
        verify(builder).isNotNull(ownerPath);
    }

    @Test @SuppressWarnings("unchecked")
    void normalListingWithoutAiClassificationDoesNotFilterOutUnscoredLeads() {
        Root<Lead> root = mock(Root.class); CriteriaBuilder builder = mock(CriteriaBuilder.class);
        var request = new LeadListRequest();
        LeadSpecifications.filter(request, null, java.time.OffsetDateTime.now()).toPredicate(root, null, builder);
        verify(root, never()).get("aiClassification");
        verify(root, never()).get("aiScoringStatus");
    }
    @Test void lockedStaffQueryIncludesOwner() throws Exception {
        var method = LeadRepository.class.getMethod("lockByIdAndOwner", UUID.class, UUID.class);
        org.assertj.core.api.Assertions.assertThat(method.getAnnotation(org.springframework.data.jpa.repository.Lock.class).value())
                .isEqualTo(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE);
        org.assertj.core.api.Assertions.assertThat(method.getAnnotation(org.springframework.data.jpa.repository.Query.class).value())
                .contains("l.leadId = :id", "l.assignedSalesStaffId = :owner");
    }
}
