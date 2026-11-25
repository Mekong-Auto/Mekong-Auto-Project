package com.mekong.sales;

import com.mekong.sales.config.TestDriveProperties;
import com.mekong.sales.dto.request.*;
import com.mekong.sales.entity.*;
import com.mekong.sales.exception.*;
import com.mekong.sales.mapper.TestDriveMapper;
import com.mekong.sales.repository.*;
import com.mekong.sales.security.*;
import com.mekong.sales.service.*;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.any;

class TestDriveServiceTest {
    private final TestDriveRepository appointments = mock(TestDriveRepository.class);
    private final TestDriveLockRepository locks = mock(TestDriveLockRepository.class);
    private final LeadRepository leads = mock(LeadRepository.class);
    private final CustomerRepository customers = mock(CustomerRepository.class);
    private final CurrentActorProvider actors = mock(CurrentActorProvider.class);
    private final Clock clock = Clock.fixed(Instant.parse("2026-11-21T10:00:00Z"), ZoneOffset.UTC);
    private final com.mekong.sales.client.VehicleClient vehicles = mock(com.mekong.sales.client.VehicleClient.class);
    @SuppressWarnings("unchecked")
    private final org.springframework.beans.factory.ObjectProvider<com.mekong.sales.client.VehicleClient> provider =
            mock(org.springframework.beans.factory.ObjectProvider.class);
    private final jakarta.persistence.EntityManager entityManager = mock(jakarta.persistence.EntityManager.class);
    private final org.springframework.transaction.PlatformTransactionManager transactions =
            mock(org.springframework.transaction.PlatformTransactionManager.class);
    private final TestDriveService service = new TestDriveService(appointments, locks, leads, customers, actors,
            new TestDriveMapper(), clock, new TestDriveProperties(60, 5), provider, entityManager, transactions);
    private final UUID owner = UUID.randomUUID(), leadId = UUID.randomUUID(), customerId = UUID.randomUUID(), id = UUID.randomUUID();
    private final OffsetDateTime future = OffsetDateTime.parse("2026-11-22T10:00:00Z");
    private Lead lead;
    private TestDriveAppointment appointment;
    @BeforeEach void setup() {
        when(actors.current()).thenReturn(new CurrentActor(owner, Set.of("CAR_SALES_STAFF")));
        lead = new Lead(); lead.setStatus(LeadStatus.NEW); lead.setCustomerId(customerId); lead.setAssignedSalesStaffId(owner);
        org.springframework.test.util.ReflectionTestUtils.setField(lead, "leadId", leadId);
        when(leads.findById(leadId)).thenReturn(Optional.of(lead));
        when(leads.lockByIdAndOwner(leadId, owner)).thenReturn(Optional.of(lead));
        appointment = new TestDriveAppointment(); appointment.setLeadId(leadId); appointment.setCustomerId(customerId);
        appointment.setSalesStaffId(owner); appointment.setVin("MR2KUAAG4N0040869"); appointment.setAppointmentDate(future);
        appointment.setLicenseImageUrl("https://example.com/test-p5.jpg"); appointment.setStatus(TestDriveStatus.SCHEDULED);
        org.springframework.test.util.ReflectionTestUtils.setField(appointment, "id", id);
        when(appointments.lockByIdAndOwner(id, owner)).thenReturn(Optional.of(appointment));
        when(appointments.findByIdAndSalesStaffId(id, owner)).thenReturn(Optional.of(appointment));
        when(provider.getIfAvailable()).thenReturn(vehicles);
        when(vehicles.findByVin(anyString())).thenAnswer(invocation -> Optional.of(new com.mekong.sales.client.VehicleInfo(
                invocation.getArgument(0), "DISPLAY", "PENDING", 1, 1)));
        when(transactions.getTransaction(any())).thenAnswer(invocation -> new org.springframework.transaction.support.SimpleTransactionStatus());
        when(appointments.saveAndFlush(any())).thenAnswer(i -> i.getArgument(0));
    }
    private CreateTestDriveRequest request() {
        var request = new CreateTestDriveRequest(); request.setLeadId(leadId.toString()); request.setVin(appointment.getVin());
        request.setAppointmentDate(future); request.setLicenseImageUrl(appointment.getLicenseImageUrl()); return request;
    }
    @Test void createDerivesSnapshotAndLocksBeforeConflictChecks() {
        var result = service.create(request());
        assertThat(result.leadId()).isEqualTo(leadId); assertThat(result.customerId()).isEqualTo(customerId);
        assertThat(result.endAt()).isEqualTo(future.plusMinutes(60));
        assertThat(result.salesStaffId()).isEqualTo(owner); assertThat(result.status()).isEqualTo(TestDriveStatus.SCHEDULED);
        var order = inOrder(vehicles, transactions, locks, leads, appointments, entityManager);
        order.verify(vehicles).findByVin(appointment.getVin());
        order.verify(transactions).getTransaction(any());
        order.verify(locks).configureTimeout(); order.verify(leads).lockByIdAndOwner(leadId, owner);
        order.verify(locks).acquire("vin:"+appointment.getVin(), "staff:"+owner);
        order.verify(appointments).conflictsVin(appointment.getVin(), future, future.plusMinutes(60), 60, null);
        order.verify(appointments).conflictsStaff(owner, future, future.plusMinutes(60), 60, null);
        order.verify(appointments).saveAndFlush(any());
        order.verify(entityManager).refresh(any(TestDriveAppointment.class));
    }
    @Test void leadEligibilityAndPastDateAreRejected() {
        lead.setCustomerId(null);
        assertCode(() -> service.create(request()), "LEAD_WITHOUT_CUSTOMER"); lead.setCustomerId(customerId);
        for (LeadStatus status : List.of(LeadStatus.WON, LeadStatus.LOST)) {
            lead.setStatus(status); assertCode(() -> service.create(request()), "LEAD_NOT_ELIGIBLE_FOR_TEST_DRIVE");
        }
        lead.setStatus(LeadStatus.NEW); var request = request(); request.setAppointmentDate(OffsetDateTime.now(clock));
        assertCode(() -> service.create(request), "APPOINTMENT_IN_PAST");
    }
    @Test void conflictsExposeOnlyTypeAndVinHasPrecedence() {
        when(appointments.conflictsVin(any(), any(), any(), anyInt(), any())).thenReturn(true);
        assertThatThrownBy(() -> service.create(request())).isInstanceOfSatisfying(TestDriveException.class,
                e -> { assertThat(e.getStatus()).isEqualTo(409); assertThat(e.getDetails()).containsOnlyKeys("type").containsEntry("type", "vin"); });
        when(appointments.conflictsVin(any(), any(), any(), anyInt(), any())).thenReturn(false);
        when(appointments.conflictsStaff(any(), any(), any(), anyInt(), any())).thenReturn(true);
        assertThatThrownBy(() -> service.create(request())).isInstanceOfSatisfying(TestDriveException.class,
                e -> assertThat(e.getDetails()).containsOnlyKeys("type").containsEntry("type", "salesStaff"));
        verify(appointments, never()).saveAndFlush(any());
    }
    @Test void rescheduleExcludesItselfAndUrlOnlyOrNoopDoesNotValidatePastDate() {
        var request = new PatchTestDriveRequest(); request.setAppointmentDate(future.plusMinutes(60)); service.patch(id, request);
        verify(appointments).conflictsVin(appointment.getVin(), future.plusMinutes(60), future.plusMinutes(120), 60, id);
        clearInvocations(appointments, locks);
        appointment.setAppointmentDate(OffsetDateTime.now(clock).minusDays(1));
        service.patch(id, new PatchTestDriveRequest());
        var identical = new PatchTestDriveRequest(); identical.setAppointmentDate(appointment.getAppointmentDate()); service.patch(id, identical);
        var url = new PatchTestDriveRequest(); url.setLicenseImageUrl("https://example.com/test-p5-new.jpg");
        assertThat(service.patch(id, url).licenseImageUrl()).endsWith("test-p5-new.jpg");
        verify(locks, never()).acquire(any(String[].class)); verify(appointments, times(1)).saveAndFlush(appointment);
    }
    @Test void ownershipQueriesNeverFallBackToUnrestrictedLookup() {
        UUID hidden = UUID.randomUUID();
        assertCode(() -> service.get(hidden), "TEST_DRIVE_NOT_FOUND");
        assertCode(() -> service.patch(hidden, new PatchTestDriveRequest()), "TEST_DRIVE_NOT_FOUND");
        var status = new TestDriveStatusRequest(); status.setStatus(TestDriveStatus.COMPLETED);
        assertCode(() -> service.status(hidden, status), "TEST_DRIVE_NOT_FOUND");
        var feedback = new TestDriveFeedbackRequest(); feedback.setFeedbackNotes("TEST-P5");
        assertCode(() -> service.feedback(hidden, feedback), "TEST_DRIVE_NOT_FOUND");
        verify(appointments, times(2)).lockByIdAndOwner(hidden, owner);
        verify(appointments, never()).lockById(any()); verify(appointments, never()).findById(any());
        assertThatThrownBy(() -> service.create(new CreateTestDriveRequest())).isInstanceOf(LeadNotFoundException.class);
    }
    @Test void completionDoesNotUpdateLeadAndAllowsRepeatFeedbackOnlyWhenCompleted() {
        var feedback = new TestDriveFeedbackRequest(); feedback.setFeedbackNotes(" TEST-P5 feedback ");
        assertCode(() -> service.feedback(id, feedback), "TEST_DRIVE_FEEDBACK_NOT_ALLOWED");
        var status = new TestDriveStatusRequest(); status.setStatus(TestDriveStatus.COMPLETED);
        service.status(id, status); assertThat(lead.getStatus()).isEqualTo(LeadStatus.NEW); verify(leads, never()).flush();
        assertThat(service.feedback(id, feedback).feedbackNotes()).isEqualTo("TEST-P5 feedback");
        feedback.setFeedbackNotes(" "); assertThat(service.feedback(id, feedback).feedbackNotes()).isNull();
        status.setStatus(TestDriveStatus.CANCELLED); assertCode(() -> service.status(id, status), "TEST_DRIVE_STATUS_TRANSITION_INVALID");
        assertCode(() -> service.patch(id, new PatchTestDriveRequest()), "TEST_DRIVE_NOT_EDITABLE");
    }
    @Test void allStatusPairsAndFutureBoundary() {
        for (TestDriveStatus from : TestDriveStatus.values()) for (TestDriveStatus to : TestDriveStatus.values()) {
            if (from == TestDriveStatus.SCHEDULED && to != TestDriveStatus.SCHEDULED) {
                assertThatCode(() -> TestDrivePolicy.transition(from, to)).doesNotThrowAnyException();
            } else assertCode(() -> TestDrivePolicy.transition(from, to), "TEST_DRIVE_STATUS_TRANSITION_INVALID");
        }
        var now = OffsetDateTime.now(clock);
        assertCode(() -> TestDrivePolicy.future(now, now), "APPOINTMENT_IN_PAST");
        assertCode(() -> TestDrivePolicy.future(now.minusNanos(1), now), "APPOINTMENT_IN_PAST");
        assertThatCode(() -> TestDrivePolicy.future(now.plusNanos(1), now)).doesNotThrowAnyException();
    }
    @Test void onlyEligibleVehiclesReachWriteTransaction() {
        String vin = appointment.getVin();
        when(vehicles.findByVin(vin)).thenReturn(Optional.empty());
        assertCode(() -> service.create(request()), "VEHICLE_NOT_FOUND");
        when(vehicles.findByVin(vin)).thenReturn(Optional.of(new com.mekong.sales.client.VehicleInfo(vin, "SOLD", "PASSED", 1, 1)));
        assertThatThrownBy(() -> service.create(request())).isInstanceOfSatisfying(TestDriveException.class, error ->
                assertThat(error.getDetails()).containsExactlyEntriesOf(Map.of("status", "SOLD")));
        when(vehicles.findByVin(vin)).thenReturn(Optional.of(new com.mekong.sales.client.VehicleInfo(vin, "TEST_DRIVE", "FAILED", 1, 1)));
        assertThatThrownBy(() -> service.create(request())).isInstanceOfSatisfying(TestDriveException.class, error -> {
            assertThat(error.getStatus()).isEqualTo(422);
            assertThat(error.getDetails()).containsExactlyEntriesOf(Map.of("status", "TEST_DRIVE", "pdiStatus", "FAILED"));
        });
        verifyNoInteractions(transactions, locks);
        verify(appointments, never()).saveAndFlush(any());
    }

    @Test void legacyEndIsInferredAndStoredEndTakesPrecedence() {
        assertThat(service.get(id).endAt()).isEqualTo(future.plusMinutes(60));
        appointment.setEndAt(future.plusMinutes(45));
        assertThat(service.get(id).endAt()).isEqualTo(future.plusMinutes(45));
    }

    @Test void inheritedVinChangeRetriesOnlyTwiceOutsideWriteTransaction() {
        var locked = new TestDriveAppointment();
        locked.setVin("RKLBA0BE4N1004345");
        locked.setAppointmentDate(future);
        locked.setStatus(TestDriveStatus.SCHEDULED);
        when(appointments.lockByIdAndOwner(id, owner)).thenReturn(Optional.of(locked));
        var patch = new PatchTestDriveRequest();
        patch.setAppointmentDate(future.plusHours(2));
        assertCode(() -> service.patch(id, patch), "TEST_DRIVE_CONCURRENT_CHANGE");
        verify(vehicles, times(3)).findByVin(appointment.getVin());
        verify(transactions, times(3)).getTransaction(any());
        verify(appointments, never()).saveAndFlush(any());
    }

    private static void assertCode(org.assertj.core.api.ThrowableAssert.ThrowingCallable action, String code) {
        assertThatThrownBy(action).isInstanceOfSatisfying(TestDriveException.class, e -> assertThat(e.getCode()).isEqualTo(code));
    }
}
