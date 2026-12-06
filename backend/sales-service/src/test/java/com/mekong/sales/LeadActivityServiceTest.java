package com.mekong.sales;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.sales.config.LeadActivityProperties;
import com.mekong.sales.dto.request.CreateLeadActivityRequest;
import com.mekong.sales.entity.*;
import com.mekong.sales.exception.LeadActivityException;
import com.mekong.sales.exception.LeadNotFoundException;
import com.mekong.sales.repository.*;
import com.mekong.sales.security.*;
import com.mekong.sales.service.LeadActivityService;
import jakarta.persistence.EntityManager;
import java.time.*;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class LeadActivityServiceTest {
    private static final OffsetDateTime NOW = OffsetDateTime.parse("2026-11-23T00:00:00.123456Z");
    private final UUID leadId = UUID.randomUUID();
    private final UUID staff = UUID.randomUUID();
    private final Lead lead = new Lead();
    private final LeadRepository leads = mock(LeadRepository.class);
    private final LeadActivityRepository activities = mock(LeadActivityRepository.class);
    private final CurrentActorProvider actors = mock(CurrentActorProvider.class);
    private final EntityManager em = mock(EntityManager.class);
    private final LeadActivityService service = new LeadActivityService(leads, activities, actors, em,
            Clock.fixed(NOW.toInstant(), ZoneOffset.UTC), new LeadActivityProperties(Duration.ofMinutes(5)));
    private final ObjectMapper json = new ObjectMapper();

    @BeforeEach void setup() {
        lead.setStatus(LeadStatus.NEW);
        when(actors.current()).thenReturn(new CurrentActor(staff, Set.of("CAR_SALES_STAFF")));
        when(leads.lockByIdAndOwner(leadId, staff)).thenReturn(Optional.of(lead));
        when(activities.saveAndFlush(any())).thenAnswer(invocation -> invocation.getArgument(0));
        doAnswer(invocation -> {
            LeadActivity row = invocation.getArgument(0);
            ReflectionTestUtils.setField(row, "createdAt", NOW);
            if (row.getOccurredAt() == null) ReflectionTestUtils.setField(row, "occurredAt", NOW);
            return null;
        }).when(em).refresh(any(LeadActivity.class));
    }

    @Test void usesPersistedDefaultAndOnlyUpdatesLeadAfterInsertingUnderOwnerLock() throws Exception {
        when(activities.latestOccurredAt(leadId)).thenReturn(NOW);
        var result = service.create(leadId, dto("CALL", null, NOW.plusDays(1)));
        assertThat(result.createdBy()).isEqualTo(staff);
        assertThat(result.occurredAt()).isEqualTo(NOW);
        assertThat(result.createdAt()).isEqualTo(NOW);
        assertThat(lead.getLastContactDate()).isEqualTo(NOW);
        assertThat(lead.getNextFollowUpDate()).isEqualTo(NOW.plusDays(1));
        var order = inOrder(leads, activities, em);
        order.verify(leads).lockByIdAndOwner(leadId, staff);
        order.verify(activities).saveAndFlush(any());
        order.verify(em).refresh(any(LeadActivity.class));
        order.verify(activities).latestOccurredAt(leadId);
        order.verify(leads).flush();
        order.verify(em).refresh(lead);
    }

    @Test void everyTerminalStatusStillAllowsAnActivityWithNoLeadWrite() throws Exception {
        for (var status : new LeadStatus[]{LeadStatus.WON, LeadStatus.LOST}) {
            lead.setStatus(status);
            assertThat(service.create(leadId, dto("CALL", null, NOW.plusDays(1))).activityType()).isEqualTo(LeadActivityType.CALL);
        }
        assertThat(lead.getLastContactDate()).isNull();
        assertThat(lead.getNextFollowUpDate()).isNull();
        verify(leads, never()).flush();
        verify(activities, never()).latestOccurredAt(any());
    }

    @Test void oldContactsCannotLowerLastContactAndOnlyLatestActivitySetsFollowUp() throws Exception {
        lead.setLastContactDate(NOW);
        lead.setNextFollowUpDate(NOW.plusHours(1));
        when(activities.latestOccurredAt(leadId)).thenReturn(NOW);
        service.create(leadId, dto("CALL", NOW.minusHours(1), NOW.plusDays(1)));
        service.create(leadId, dto("NOTE", NOW.minusHours(1), NOW.plusDays(1)));
        service.create(leadId, dto("EMAIL", NOW, null));
        verify(leads, never()).flush();
        service.create(leadId, dto("NOTE", NOW, NOW.plusDays(1)));
        assertThat(lead.getLastContactDate()).isEqualTo(NOW);
        assertThat(lead.getNextFollowUpDate()).isEqualTo(NOW.plusDays(1));
        verify(leads).flush();
    }

    @Test void contactAndFollowUpUseDifferentComparisons() throws Exception {
        when(activities.latestOccurredAt(leadId)).thenReturn(NOW.plusMinutes(2));
        service.create(leadId, dto("TEST_DRIVE", NOW, NOW.plusDays(1)));
        assertThat(lead.getLastContactDate()).isEqualTo(NOW);
        assertThat(lead.getNextFollowUpDate()).isNull();
        verify(leads).flush();
    }

    @Test void validatesFutureSkewAndExactNextActionBoundary() throws Exception {
        service.create(leadId, dto("NOTE", NOW.plusMinutes(5), null));
        assertThatThrownBy(() -> service.create(leadId, dto("NOTE", NOW.plusMinutes(5).plusNanos(1_000), null)))
                .isInstanceOfSatisfying(LeadActivityException.class, e -> assertThat(e.getCode()).isEqualTo("ACTIVITY_IN_FUTURE"));
        assertThatThrownBy(() -> service.create(leadId, dto("NOTE", null, NOW)))
                .isInstanceOfSatisfying(LeadActivityException.class, e -> assertThat(e.getCode()).isEqualTo("NEXT_ACTION_NOT_AFTER_ACTIVITY"));
        verify(leads, never()).flush();
    }

    @Test void staffCannotLockSomeoneElsesLeadAndManagerLocksById() throws Exception {
        var request = dto("NOTE", NOW, null);
        var missing = UUID.randomUUID();
        assertThatThrownBy(() -> service.create(missing, request)).isInstanceOf(LeadNotFoundException.class);
        verifyNoInteractions(activities);
        when(actors.current()).thenReturn(new CurrentActor(staff, Set.of("SALES_MANAGER")));
        when(leads.lockById(missing)).thenReturn(Optional.of(lead));
        service.create(missing, request);
        verify(leads).lockById(missing);
    }

    @Test void managerRecordsActivityOnUnassignedLeadWithoutAssigningOwnerAndStaffIsBlocked() {
        UUID managerId = UUID.randomUUID();
        Lead unassigned = new Lead();
        unassigned.setStatus(LeadStatus.NEW);
        unassigned.setAssignedSalesStaffId(null);

        when(actors.current()).thenReturn(new CurrentActor(staff, Set.of("CAR_SALES_STAFF")));
        when(leads.lockByIdAndOwner(leadId, staff)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.create(leadId, dto("CALL", NOW, null)))
                .isInstanceOf(LeadNotFoundException.class);
        verifyNoInteractions(activities);

        when(actors.current()).thenReturn(new CurrentActor(managerId, Set.of("SALES_MANAGER")));
        when(leads.lockById(leadId)).thenReturn(Optional.of(unassigned));
        when(activities.latestOccurredAt(leadId)).thenReturn(NOW);
        var saved = service.create(leadId, dto("CALL", NOW, NOW.plusDays(1)));
        assertThat(saved.createdBy()).isEqualTo(managerId);
        assertThat(unassigned.getAssignedSalesStaffId()).isNull();
    }

    private CreateLeadActivityRequest dto(String type, OffsetDateTime occurred, OffsetDateTime next) {
        var node = json.createObjectNode().put("activityType", type).put("summary", "fixture summary");
        if (occurred != null) node.put("occurredAt", occurred.toString());
        if (next != null) node.put("nextActionAt", next.toString());
        return json.convertValue(node, CreateLeadActivityRequest.class);
    }
}
