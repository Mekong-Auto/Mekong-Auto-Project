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
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.security.access.AccessDeniedException;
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
        lead.setCustomerId(customerId);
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

    @Test void createAndPatchVerifyManagedLicenseImageBeforeWriteTransaction() {
        var storage = mock(com.mekong.sales.client.LicenseImageStorage.class);
        @SuppressWarnings("unchecked")
        org.springframework.beans.factory.ObjectProvider<com.mekong.sales.client.LicenseImageStorage> storageProvider =
                mock(org.springframework.beans.factory.ObjectProvider.class);
        when(storageProvider.getIfAvailable()).thenReturn(storage);
        var imageService = new TestDriveLicenseImageService(
                leads, actors, storageProvider, mock(LicenseImageValidationPolicy.class), "https://api.mekongauto.example");
        @SuppressWarnings("unchecked")
        org.springframework.beans.factory.ObjectProvider<TestDriveLicenseImageService> imageProvider =
                mock(org.springframework.beans.factory.ObjectProvider.class);
        when(imageProvider.getIfAvailable()).thenReturn(imageService);
        var verifiedService = new TestDriveService(appointments, locks, leads, customers, actors,
                new TestDriveMapper(), clock, new TestDriveProperties(60, 5), provider, imageProvider,
                entityManager, transactions);

        UUID imgId = UUID.randomUUID();
        String managedUrl = "https://api.mekongauto.example/api/v1/sales/test-drives/license-images/" + leadId + "/" + imgId;
        when(storage.stat(leadId, imgId)).thenReturn(
                new com.mekong.sales.client.LicenseImageStorage.StoredImageMetadata(leadId, imgId, "image/jpeg", 1024));

        // 1. Valid managed URL verifies before write transaction
        var validReq = request();
        validReq.setLicenseImageUrl(managedUrl);
        verifiedService.create(validReq);
        var order = inOrder(storage, transactions, locks, appointments);
        order.verify(storage).stat(leadId, imgId);
        order.verify(transactions).getTransaction(any());
        order.verify(locks).acquire(anyString(), anyString());
        order.verify(appointments).saveAndFlush(any());

        // 2. Cross-lead, encoded URL, missing image, and storage unavailable fail before write transaction
        clearInvocations(transactions, locks, appointments, storage);
        var crossLeadReq = request();
        crossLeadReq.setLicenseImageUrl("https://api.mekongauto.example/api/v1/sales/test-drives/license-images/"
                + UUID.randomUUID() + "/" + imgId);
        assertCode(() -> verifiedService.create(crossLeadReq), "TEST_DRIVE_LICENSE_IMAGE_LEAD_MISMATCH");

        var encodedReq = request();
        encodedReq.setLicenseImageUrl("https://api.mekongauto.example/api/v1/sales/test-drives/license-%69mages/"
                + leadId + "/" + imgId);
        assertCode(() -> verifiedService.create(encodedReq), "TEST_DRIVE_LICENSE_IMAGE_INVALID");

        UUID missingImg = UUID.randomUUID();
        when(storage.stat(leadId, missingImg))
                .thenThrow(new com.mekong.sales.client.LicenseImageStorage.StorageNotFoundException("missing"));
        var missingReq = request();
        missingReq.setLicenseImageUrl("https://api.mekongauto.example/api/v1/sales/test-drives/license-images/"
                + leadId + "/" + missingImg);
        assertCode(() -> verifiedService.create(missingReq), "TEST_DRIVE_LICENSE_IMAGE_NOT_FOUND");

        UUID downImg = UUID.randomUUID();
        when(storage.stat(leadId, downImg))
                .thenThrow(new com.mekong.sales.client.LicenseImageStorage.StorageUnavailableException("down"));
        var downReq = request();
        downReq.setLicenseImageUrl("https://api.mekongauto.example/api/v1/sales/test-drives/license-images/"
                + leadId + "/" + downImg);
        assertThatThrownBy(() -> verifiedService.create(downReq))
                .isInstanceOfSatisfying(TestDriveException.class, e -> assertThat(e.getStatus()).isEqualTo(503));

        verifyNoInteractions(transactions, locks);
        verify(appointments, never()).saveAndFlush(any());

        // 3. PATCH: changed managed URL verifies before transaction; no-op does not UPDATE or call storage
        var patchNew = new PatchTestDriveRequest();
        patchNew.setLicenseImageUrl(managedUrl);
        verifiedService.patch(id, patchNew);
        verify(storage).stat(leadId, imgId);
        verify(appointments).saveAndFlush(any());

        clearInvocations(storage, appointments);
        var patchNoOp = new PatchTestDriveRequest();
        patchNoOp.setLicenseImageUrl(appointment.getLicenseImageUrl());
        verifiedService.patch(id, patchNoOp);
        verifyNoInteractions(storage);
        verify(appointments, never()).saveAndFlush(any());

        // 4. Legacy external URL remains compatible on create
        var legacyReq = request();
        legacyReq.setLicenseImageUrl("https://cdn.example.com/legacy-dl.jpg");
        verifiedService.create(legacyReq);
        verifyNoInteractions(storage);
    }

    @Test void unassignedLeadRejectsManagerWithLeadUnassignedAndHidesFromStaff() {
        lead.setAssignedSalesStaffId(null);
        when(actors.current()).thenReturn(new CurrentActor(UUID.randomUUID(), Set.of("SALES_MANAGER")));
        assertCode(() -> service.create(request()), "LEAD_UNASSIGNED");
        verifyNoInteractions(vehicles, appointments);

        when(actors.current()).thenReturn(new CurrentActor(owner, Set.of("CAR_SALES_STAFF")));
        assertThatThrownBy(() -> service.create(request())).isInstanceOf(LeadNotFoundException.class);
        verifyNoInteractions(vehicles, appointments);
    }

    @Test void managerAssignmentReassignsAppointmentPreservesLeadOwnerAndSwitchesStaffAccess() {
        UUID managerId = UUID.randomUUID();
        UUID nextStaff = UUID.randomUUID();
        var staffDir = mock(com.mekong.sales.client.SalesStaffDirectory.class);
        @SuppressWarnings("unchecked")
        ObjectProvider<com.mekong.sales.client.SalesStaffDirectory> staffProvider = mock(ObjectProvider.class);
        when(staffProvider.getIfAvailable()).thenReturn(staffDir);
        when(staffDir.isActiveSalesStaff(nextStaff)).thenReturn(true);
        var mgrService = new TestDriveService(appointments, locks, leads, customers, actors,
                new TestDriveMapper(), Clock.fixed(clock.instant(), ZoneOffset.UTC), new TestDriveProperties(60, 5), provider, null,
                staffProvider, entityManager, transactions);
        when(actors.current()).thenReturn(new CurrentActor(managerId, Set.of("SALES_MANAGER")));
        when(appointments.lockById(id)).thenReturn(Optional.of(appointment));
        when(vehicles.findVehicleDisplayByVins(List.of(appointment.getVin()))).thenReturn(Map.of(
                appointment.getVin(), new com.mekong.sales.client.VehicleDisplayInfo(1, "Toyota Corolla Cross", 1, "1.8HEV")));

        var req = new TestDriveAssignmentRequest();
        req.setSalesStaffId(nextStaff.toString());
        var res = mgrService.assignment(id, req);

        assertThat(res.salesStaffId()).isEqualTo(nextStaff);
        assertThat(res.modelName()).isEqualTo("Toyota Corolla Cross");
        assertThat(lead.getAssignedSalesStaffId()).isEqualTo(owner);
        var order = inOrder(staffDir, transactions, locks, appointments, entityManager, vehicles);
        order.verify(staffDir).isActiveSalesStaff(nextStaff);
        order.verify(transactions).getTransaction(any());
        order.verify(locks).configureTimeout();
        order.verify(appointments).lockById(id);
        order.verify(locks).acquire("vin:" + appointment.getVin(), "staff:" + owner, "staff:" + nextStaff);
        order.verify(appointments).conflictsStaff(eq(nextStaff), any(), any(), eq(60), eq(id));
        order.verify(appointments).saveAndFlush(appointment);
        order.verify(entityManager).refresh(appointment);
        order.verify(vehicles).findVehicleDisplayByVins(List.of(appointment.getVin()));

        when(actors.current()).thenReturn(new CurrentActor(owner, Set.of("CAR_SALES_STAFF")));
        when(appointments.findByIdAndSalesStaffId(id, owner)).thenReturn(Optional.empty());
        assertCode(() -> mgrService.get(id), "TEST_DRIVE_NOT_FOUND");

        when(actors.current()).thenReturn(new CurrentActor(nextStaff, Set.of("CAR_SALES_STAFF")));
        when(appointments.findByIdAndSalesStaffId(id, nextStaff)).thenReturn(Optional.of(appointment));
        assertThat(mgrService.get(id).salesStaffId()).isEqualTo(nextStaff);
    }

    @Test void assignmentRejectsNonManagerInactiveStaffIdentityDownPastAndTerminalAndNoOpsSameStaff() {
        UUID managerId = UUID.randomUUID();
        UUID nextStaff = UUID.randomUUID();
        var staffDir = mock(com.mekong.sales.client.SalesStaffDirectory.class);
        @SuppressWarnings("unchecked")
        ObjectProvider<com.mekong.sales.client.SalesStaffDirectory> staffProvider = mock(ObjectProvider.class);
        when(staffProvider.getIfAvailable()).thenReturn(staffDir);
        var mgrService = new TestDriveService(appointments, locks, leads, customers, actors,
                new TestDriveMapper(), Clock.fixed(clock.instant(), ZoneOffset.UTC), new TestDriveProperties(60, 5), provider, null,
                staffProvider, entityManager, transactions);
        var req = new TestDriveAssignmentRequest();
        req.setSalesStaffId(nextStaff.toString());

        when(actors.current()).thenReturn(new CurrentActor(owner, Set.of("CAR_SALES_STAFF")));
        assertThatThrownBy(() -> mgrService.assignment(id, req)).isInstanceOf(AccessDeniedException.class);
        when(actors.current()).thenReturn(new CurrentActor(managerId, Set.of("GENERAL_MANAGER")));
        assertThatThrownBy(() -> mgrService.assignment(id, req)).isInstanceOf(AccessDeniedException.class);

        when(actors.current()).thenReturn(new CurrentActor(managerId, Set.of("SALES_MANAGER")));
        when(staffDir.isActiveSalesStaff(nextStaff)).thenReturn(false);
        assertThatThrownBy(() -> mgrService.assignment(id, req))
                .isInstanceOfSatisfying(org.springframework.web.server.ResponseStatusException.class,
                        e -> assertThat(e.getStatusCode().value()).isEqualTo(400));

        when(staffProvider.getIfAvailable()).thenReturn(null);
        assertThatThrownBy(() -> mgrService.assignment(id, req))
                .isInstanceOfSatisfying(org.springframework.web.server.ResponseStatusException.class,
                        e -> assertThat(e.getStatusCode().value()).isEqualTo(503));

        when(staffProvider.getIfAvailable()).thenReturn(staffDir);
        when(staffDir.isActiveSalesStaff(nextStaff)).thenReturn(true);
        when(appointments.lockById(id)).thenReturn(Optional.of(appointment));

        appointment.setStatus(TestDriveStatus.COMPLETED);
        assertCode(() -> mgrService.assignment(id, req), "TEST_DRIVE_NOT_EDITABLE");

        appointment.setStatus(TestDriveStatus.SCHEDULED);
        appointment.setAppointmentDate(OffsetDateTime.ofInstant(clock.instant(), ZoneOffset.UTC));
        assertCode(() -> mgrService.assignment(id, req), "TEST_DRIVE_ALREADY_STARTED");

        appointment.setAppointmentDate(future);
        var sameReq = new TestDriveAssignmentRequest();
        sameReq.setSalesStaffId(owner.toString());
        when(staffDir.isActiveSalesStaff(owner)).thenReturn(true);
        var noOp = mgrService.assignment(id, sameReq);
        assertThat(noOp.salesStaffId()).isEqualTo(owner);
        verify(appointments, never()).saveAndFlush(any());
        verify(appointments, never()).conflictsStaff(any(), any(), any(), anyInt(), any());

        when(appointments.conflictsStaff(eq(nextStaff), any(), any(), eq(60), eq(id))).thenReturn(true);
        assertCode(() -> mgrService.assignment(id, req), "TEST_DRIVE_CONFLICT");
        verify(appointments, never()).saveAndFlush(any());
    }

    @Test void listEnrichesVehicleInSingleBatchAndDegradesGracefullyWhenUnavailable() {
        var second = new TestDriveAppointment();
        ReflectionTestUtils.setField(second, "id", UUID.randomUUID());
        second.setLeadId(leadId);
        second.setSalesStaffId(owner);
        second.setVin("MHFBA3FS2R1055002");
        second.setAppointmentDate(future.plusHours(2));
        second.setStatus(TestDriveStatus.SCHEDULED);

        when(actors.current()).thenReturn(new CurrentActor(UUID.randomUUID(), Set.of("SALES_MANAGER")));
        when(appointments.findAll(any(org.springframework.data.jpa.domain.Specification.class), any(org.springframework.data.domain.Pageable.class)))
                .thenReturn(new org.springframework.data.domain.PageImpl<>(List.of(appointment, second)));
        when(vehicles.findVehicleDisplayByVins(any())).thenReturn(Map.of(
                appointment.getVin(), new com.mekong.sales.client.VehicleDisplayInfo(2, "Toyota Corolla Altis", 7, "1.8G CVT"),
                "MHFBA3FS2R1055002", new com.mekong.sales.client.VehicleDisplayInfo(8, "Toyota Veloz Cross", 32, "CVT")));

        var page = service.list(new TestDriveListRequest());
        assertThat(page.data()).hasSize(2);
        assertThat(page.data().get(0).modelName()).isEqualTo("Toyota Corolla Altis");
        assertThat(page.data().get(1).variantId()).isEqualTo(32);
        verify(vehicles, times(1)).findVehicleDisplayByVins(any());

        when(vehicles.findVehicleDisplayByVins(any())).thenThrow(TestDriveException.vehicleUnavailable());
        var degraded = service.list(new TestDriveListRequest());
        assertThat(degraded.data()).hasSize(2);
        assertThat(degraded.data().get(0).modelId()).isNull();
        assertThat(degraded.data().get(0).vin()).isEqualTo(appointment.getVin());
    }

    @Test void statusAndFeedbackEnrichVehicleAfterWriteTransactionCommits() {
        when(appointments.lockByIdAndOwner(id, owner)).thenReturn(Optional.of(appointment));
        when(vehicles.findVehicleDisplayByVins(List.of(appointment.getVin()))).thenReturn(Map.of(
                appointment.getVin(), new com.mekong.sales.client.VehicleDisplayInfo(2, "Toyota Corolla Altis", 7, "1.8G CVT")));

        var statusReq = new TestDriveStatusRequest();
        statusReq.setStatus(TestDriveStatus.COMPLETED);
        var statusRes = service.status(id, statusReq);
        assertThat(statusRes.modelName()).isEqualTo("Toyota Corolla Altis");

        var order = inOrder(transactions, appointments, entityManager, vehicles);
        order.verify(transactions).getTransaction(any());
        order.verify(appointments).saveAndFlush(appointment);
        order.verify(entityManager).refresh(appointment);
        order.verify(vehicles).findVehicleDisplayByVins(List.of(appointment.getVin()));

        var feedbackReq = new TestDriveFeedbackRequest();
        feedbackReq.setFeedbackNotes("Good");
        var feedbackRes = service.feedback(id, feedbackReq);
        assertThat(feedbackRes.variantName()).isEqualTo("1.8G CVT");
    }

    private static void assertCode(org.assertj.core.api.ThrowableAssert.ThrowingCallable action, String code) {
        assertThatThrownBy(action).isInstanceOfSatisfying(TestDriveException.class, e -> assertThat(e.getCode()).isEqualTo(code));
    }
}
