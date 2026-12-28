package com.mekong.sales;

import com.mekong.sales.client.SalesStaffDirectory;
import com.mekong.sales.dto.response.TestDriveResponse;
import com.mekong.sales.entity.Customer;
import com.mekong.sales.entity.CustomerTestDriveRequest;
import com.mekong.sales.entity.CustomerTestDriveRequestStatus;
import com.mekong.sales.entity.Lead;
import com.mekong.sales.entity.TestDriveAppointment;
import com.mekong.sales.entity.TestDriveStatus;
import com.mekong.sales.exception.CustomerTestDriveRequestException;
import com.mekong.sales.exception.TestDriveException;
import com.mekong.sales.repository.CustomerRepository;
import com.mekong.sales.repository.CustomerTestDriveRequestRepository;
import com.mekong.sales.repository.LeadRepository;
import com.mekong.sales.repository.TestDriveLockRepository;
import com.mekong.sales.repository.TestDriveRepository;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.security.CurrentActorProvider;
import com.mekong.sales.service.CustomerTestDriveRequestCodeGenerator;
import com.mekong.sales.service.CustomerTestDriveRequestService;
import com.mekong.sales.service.CustomerTestDriveRequestService.ConfirmCommand;
import com.mekong.sales.service.CustomerTestDriveRequestService.CreateCommand;
import com.mekong.sales.service.TestDriveService;
import jakarta.persistence.EntityManager;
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
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.SimpleTransactionStatus;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class CustomerTestDriveRequestServiceTest {
    private final CustomerTestDriveRequestRepository requests = mock(CustomerTestDriveRequestRepository.class);
    private final CustomerRepository customers = mock(CustomerRepository.class);
    private final LeadRepository leads = mock(LeadRepository.class);
    private final TestDriveRepository appointments = mock(TestDriveRepository.class);
    private final TestDriveService testDriveService = mock(TestDriveService.class);
    private final TestDriveLockRepository locks = mock(TestDriveLockRepository.class);
    private final CustomerTestDriveRequestCodeGenerator codeGenerator = mock(CustomerTestDriveRequestCodeGenerator.class);
    private final CurrentActorProvider actors = mock(CurrentActorProvider.class);
    @SuppressWarnings("unchecked")
    private final ObjectProvider<SalesStaffDirectory> salesStaffProvider = mock(ObjectProvider.class);
    private final SalesStaffDirectory salesStaffDirectory = mock(SalesStaffDirectory.class);
    private final Clock clock = Clock.fixed(Instant.parse("2026-12-25T01:00:00Z"), ZoneOffset.UTC); // 08:00 VN
    private final EntityManager entityManager = mock(EntityManager.class);
    private final PlatformTransactionManager transactions = mock(PlatformTransactionManager.class);

    private final CustomerTestDriveRequestService service = new CustomerTestDriveRequestService(
            requests, customers, leads, appointments, testDriveService, locks, codeGenerator,
            actors, salesStaffProvider, clock, entityManager, transactions);

    private final UUID customerUserId = UUID.randomUUID();
    private final UUID otherUserId = UUID.randomUUID();
    private final UUID customerId = UUID.randomUUID();
    private final UUID managerId = UUID.randomUUID();
    private final UUID staffId = UUID.randomUUID();
    private final UUID requestId = UUID.randomUUID();
    private final UUID leadId = UUID.randomUUID();
    private final UUID appointmentId = UUID.randomUUID();

    private final OffsetDateTime futureStartVn = OffsetDateTime.parse("2026-12-26T09:00:00+07:00");
    private final OffsetDateTime futureEndVn = OffsetDateTime.parse("2026-12-26T10:00:00+07:00");

    @BeforeEach
    void setup() {
        when(transactions.getTransaction(any())).thenAnswer(inv -> new SimpleTransactionStatus());
        when(salesStaffProvider.getIfAvailable()).thenReturn(salesStaffDirectory);
        when(salesStaffDirectory.isActiveSalesStaff(staffId)).thenReturn(true);
        when(codeGenerator.next(anyInt(), anyInt()))
                .thenReturn(new CustomerTestDriveRequestCodeGenerator.Code(2026, 1, "TDR-2026-0001"));
        when(requests.saveAndFlush(any())).thenAnswer(inv -> {
            CustomerTestDriveRequest r = inv.getArgument(0);
            if (r.getId() == null) {
                ReflectionTestUtils.setField(r, "id", requestId);
            }
            return r;
        });
    }

    private CreateCommand validCreateCommand() {
        return new CreateCommand(
                "Nguyen Van A",
                "0901234567",
                "a@example.com",
                "CAMRY",
                "camry-2-5hv",
                "Camry 2.5HV",
                futureStartVn,
                futureEndVn,
                "Showroom Quan 1",
                "Muon lai thu buoi sang");
    }

    private Customer linkedCustomer(UUID cid, UUID uid) {
        Customer c = new Customer();
        ReflectionTestUtils.setField(c, "customerId", cid);
        ReflectionTestUtils.setField(c, "userId", uid);
        return c;
    }

    private CustomerTestDriveRequest pendingRequest(UUID linkedCustomerId) {
        CustomerTestDriveRequest r = new CustomerTestDriveRequest();
        ReflectionTestUtils.setField(r, "id", requestId);
        r.setRequestCode("TDR-2026-0001");
        r.setCustomerUserId(customerUserId);
        r.setCustomerId(linkedCustomerId);
        r.setContactFullName("Nguyen Van A");
        r.setContactPhone("0901234567");
        r.setContactEmail("a@example.com");
        r.setModelCode("CAMRY");
        r.setTrimId("camry-2-5hv");
        r.setTrimName("Camry 2.5HV");
        r.setPreferredStartAt(futureStartVn);
        r.setPreferredEndAt(futureEndVn);
        r.setLocation("Showroom Quan 1");
        r.setStatus(CustomerTestDriveRequestStatus.PENDING);
        return r;
    }

    @Test
    void customerWithoutCustomerLinkCanCreateRequestWithoutAutoMatching() {
        when(actors.current()).thenReturn(new CurrentActor(customerUserId, Set.of("CUSTOMER")));
        when(customers.findCustomerIdByUserId(customerUserId)).thenReturn(Optional.empty());

        var result = service.createForCustomer(validCreateCommand(), "idem-no-link");

        assertThat(result.requestCode()).isEqualTo("TDR-2026-0001");
        assertThat(result.customerUserId()).isEqualTo(customerUserId);
        assertThat(result.customerId()).isNull();
        assertThat(result.trimId()).isEqualTo("camry-2-5hv");
        assertThat(result.status()).isEqualTo(CustomerTestDriveRequestStatus.PENDING);
        verify(customers).findCustomerIdByUserId(customerUserId);
        verify(customers, never()).findByNormalizedPhone(anyString());
        verify(customers, never()).findAllByNormalizedEmail(anyString());
        verifyNoInteractions(appointments);
    }

    @Test
    void createRequiresIdempotencyKey() {
        when(actors.current()).thenReturn(new CurrentActor(customerUserId, Set.of("CUSTOMER")));

        assertThatThrownBy(() -> service.createForCustomer(validCreateCommand(), null))
                .isInstanceOf(CustomerTestDriveRequestException.class)
                .satisfies(ex -> {
                    var e = (CustomerTestDriveRequestException) ex;
                    assertThat(e.getStatus()).isEqualTo(400);
                    assertThat(e.getCode()).isEqualTo("IDEMPOTENCY_KEY_REQUIRED");
                });

        assertThatThrownBy(() -> service.createForCustomer(validCreateCommand(), "   "))
                .isInstanceOf(CustomerTestDriveRequestException.class)
                .satisfies(ex -> {
                    var e = (CustomerTestDriveRequestException) ex;
                    assertThat(e.getStatus()).isEqualTo(400);
                    assertThat(e.getCode()).isEqualTo("IDEMPOTENCY_KEY_REQUIRED");
                });

        verifyNoInteractions(requests);
    }

    @Test
    void nonCustomerCannotCreateCustomerTestDriveRequest() {
        when(actors.current()).thenReturn(new CurrentActor(staffId, Set.of("CAR_SALES_STAFF")));

        assertThatThrownBy(() -> service.createForCustomer(validCreateCommand(), "idem-1"))
                .isInstanceOf(AccessDeniedException.class);
        verifyNoInteractions(requests);
    }

    @Test
    void createValidatesTimezoneSlotLengthTrimIdAndContactFields() {
        when(actors.current()).thenReturn(new CurrentActor(customerUserId, Set.of("CUSTOMER")));

        CreateCommand pastInVn = new CreateCommand(
                "Nguyen Van A", "0901234567", null, "CAMRY", "camry-2-0q", null,
                OffsetDateTime.parse("2026-12-25T07:59:00+07:00"),
                OffsetDateTime.parse("2026-12-25T08:59:00+07:00"),
                "Showroom", null);
        assertThatThrownBy(() -> service.createForCustomer(pastInVn, "idem-past"))
                .isInstanceOf(CustomerTestDriveRequestException.class)
                .extracting("code").isEqualTo("PREFERRED_TIME_IN_PAST");

        CreateCommand tooLongSlot = new CreateCommand(
                "Nguyen Van A", "0901234567", null, "CAMRY", "camry-2-0q", null,
                futureStartVn, futureStartVn.plusHours(5), "Showroom", null);
        assertThatThrownBy(() -> service.createForCustomer(tooLongSlot, "idem-slot"))
                .isInstanceOf(CustomerTestDriveRequestException.class)
                .extracting("code").isEqualTo("INVALID_PREFERRED_TIME_RANGE");

        CreateCommand badPhone = new CreateCommand(
                "Nguyen Van A", "abc", null, "CAMRY", "camry-2-0q", null,
                futureStartVn, futureEndVn, "Showroom", null);
        assertThatThrownBy(() -> service.createForCustomer(badPhone, "idem-phone"))
                .isInstanceOf(CustomerTestDriveRequestException.class)
                .extracting("code").isEqualTo("INVALID_CONTACT_PHONE");

        CreateCommand badEmail = new CreateCommand(
                "Nguyen Van A", "0901234567", "not-an-email", "CAMRY", "camry-2-0q", null,
                futureStartVn, futureEndVn, "Showroom", null);
        assertThatThrownBy(() -> service.createForCustomer(badEmail, "idem-email"))
                .isInstanceOf(CustomerTestDriveRequestException.class)
                .extracting("code").isEqualTo("INVALID_CONTACT_EMAIL");

        CreateCommand badTrim = new CreateCommand(
                "Nguyen Van A", "0901234567", null, "CAMRY", "bad trim id!", null,
                futureStartVn, futureEndVn, "Showroom", null);
        assertThatThrownBy(() -> service.createForCustomer(badTrim, "idem-trim"))
                .isInstanceOf(CustomerTestDriveRequestException.class)
                .extracting("code").isEqualTo("INVALID_TRIM_ID");
    }

    @Test
    void idempotencyReturnsExistingEvenAfterPreferredTimePassesAndDetectsDelimiterAmbiguity() {
        when(actors.current()).thenReturn(new CurrentActor(customerUserId, Set.of("CUSTOMER")));
        when(customers.findCustomerIdByUserId(customerUserId)).thenReturn(Optional.of(customerId));
        when(requests.findByCustomerUserIdAndIdempotencyKey(customerUserId, "idem-1"))
                .thenReturn(Optional.empty());

        CreateCommand original = new CreateCommand(
                "Nguyen Van A", "0901234567", "a@example.com", "CAMRY",
                "camry-2-5hv", "Camry 2.5HV",
                OffsetDateTime.parse("2026-12-25T08:30:00+07:00"),
                OffsetDateTime.parse("2026-12-25T09:30:00+07:00"),
                "Showroom|Quan 1", "Note;1");

        var first = service.createForCustomer(original, "idem-1");
        assertThat(first.requestId()).isEqualTo(requestId);

        ArgumentCaptor<CustomerTestDriveRequest> captor = ArgumentCaptor.forClass(CustomerTestDriveRequest.class);
        verify(requests).saveAndFlush(captor.capture());

        CustomerTestDriveRequest stored = pendingRequest(customerId);
        stored.setPreferredStartAt(original.preferredStartAt());
        stored.setPreferredEndAt(original.preferredEndAt());
        stored.setLocation("Showroom|Quan 1");
        stored.setNotes("Note;1");
        stored.setRequestPayloadHash(captor.getValue().getRequestPayloadHash());

        when(requests.findByCustomerUserIdAndIdempotencyKey(customerUserId, "idem-1"))
                .thenReturn(Optional.of(stored));

        // Simulate time advancing past preferredStartAt (now = 10:00 VN > 08:30 VN)
        Clock laterClock = Clock.fixed(Instant.parse("2026-12-25T03:00:00Z"), ZoneOffset.UTC);
        var laterService = new CustomerTestDriveRequestService(
                requests, customers, leads, appointments, testDriveService, locks, codeGenerator,
                actors, salesStaffProvider, laterClock, entityManager, transactions);

        var replayAfterPast = laterService.createForCustomer(original, "idem-1");
        assertThat(replayAfterPast.requestId()).isEqualTo(requestId);
        verify(requests, times(1)).saveAndFlush(any());

        // Delimiter ambiguity check: shifting boundary between location & notes must produce 409
        CreateCommand shiftedDelimiter = new CreateCommand(
                "Nguyen Van A", "0901234567", "a@example.com", "CAMRY",
                "camry-2-5hv", "Camry 2.5HV",
                original.preferredStartAt(),
                original.preferredEndAt(),
                "Showroom|Quan 1;Note", "1");
        assertThatThrownBy(() -> laterService.createForCustomer(shiftedDelimiter, "idem-1"))
                .isInstanceOf(CustomerTestDriveRequestException.class)
                .satisfies(ex -> {
                    var e = (CustomerTestDriveRequestException) ex;
                    assertThat(e.getStatus()).isEqualTo(409);
                    assertThat(e.getCode()).isEqualTo("IDEMPOTENCY_KEY_CONFLICT");
                });
    }

    @Test
    void customerCannotReadOtherUsersRequestAndCanCancelOnlyPending() {
        when(actors.current()).thenReturn(new CurrentActor(otherUserId, Set.of("CUSTOMER")));
        when(requests.findByIdAndCustomerUserId(requestId, otherUserId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.getForCustomer(requestId))
                .isInstanceOf(CustomerTestDriveRequestException.class)
                .satisfies(ex -> assertThat(((CustomerTestDriveRequestException) ex).getStatus()).isEqualTo(404));

        when(actors.current()).thenReturn(new CurrentActor(customerUserId, Set.of("CUSTOMER")));
        CustomerTestDriveRequest confirmed = pendingRequest(customerId);
        confirmed.setStatus(CustomerTestDriveRequestStatus.CONFIRMED);
        when(requests.lockByIdAndCustomerUserId(requestId, customerUserId)).thenReturn(Optional.of(confirmed));

        assertThatThrownBy(() -> service.cancelForCustomer(requestId, "Doi y"))
                .isInstanceOf(CustomerTestDriveRequestException.class)
                .extracting("code").isEqualTo("REQUEST_NOT_CANCELLABLE");
    }

    @Test
    void managerCanAssignAndStaffCannotAssignOrViewOthers() {
        when(actors.current()).thenReturn(new CurrentActor(staffId, Set.of("CAR_SALES_STAFF")));
        assertThatThrownBy(() -> service.assign(requestId, staffId))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.listForSales(null, otherUserId, false, 1, 20))
                .isInstanceOf(AccessDeniedException.class);

        when(actors.current()).thenReturn(new CurrentActor(managerId, Set.of("SALES_MANAGER")));
        CustomerTestDriveRequest req = pendingRequest(customerId);
        when(requests.lockById(requestId)).thenReturn(Optional.of(req));

        var assigned = service.assign(requestId, staffId);
        assertThat(assigned.assignedSalesStaffId()).isEqualTo(staffId);
        assertThat(assigned.assignedBy()).isEqualTo(managerId);
    }

    @Test
    void rejectRequiresReasonAndEnforcesStaffOwnership() {
        when(actors.current()).thenReturn(new CurrentActor(staffId, Set.of("CAR_SALES_STAFF")));
        assertThatThrownBy(() -> service.reject(requestId, "   "))
                .isInstanceOf(CustomerTestDriveRequestException.class)
                .extracting("code").isEqualTo("REJECTION_REASON_REQUIRED");

        when(requests.lockByIdAndAssignedSalesStaffId(requestId, staffId)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.reject(requestId, "Het xe lai thu"))
                .isInstanceOf(CustomerTestDriveRequestException.class)
                .satisfies(ex -> assertThat(((CustomerTestDriveRequestException) ex).getStatus()).isEqualTo(404));

        CustomerTestDriveRequest assigned = pendingRequest(customerId);
        assigned.setAssignedSalesStaffId(staffId);
        when(requests.lockByIdAndAssignedSalesStaffId(requestId, staffId)).thenReturn(Optional.of(assigned));

        var rejected = service.reject(requestId, "Het xe lai thu");
        assertThat(rejected.status()).isEqualTo(CustomerTestDriveRequestStatus.REJECTED);
        assertThat(rejected.rejectionReason()).isEqualTo("Het xe lai thu");
    }

    @Test
    void confirmEnforcesVerifiedCustomerUserLinkAndRejectsUnlinkedOrMismatched() {
        when(actors.current()).thenReturn(new CurrentActor(staffId, Set.of("CAR_SALES_STAFF")));
        CustomerTestDriveRequest unlinkedReq = pendingRequest(null);
        unlinkedReq.setAssignedSalesStaffId(staffId);
        when(requests.lockByIdAndAssignedSalesStaffId(requestId, staffId)).thenReturn(Optional.of(unlinkedReq));

        ConfirmCommand cmd = new ConfirmCommand(
                null, leadId, "MR2KUAAG4N0040869", futureStartVn, "https://example.com/dl.jpg");

        // 1. Lead has null customerId -> 422 CUSTOMER_LINK_REQUIRED
        Lead leadNoCustomer = new Lead();
        leadNoCustomer.setAssignedSalesStaffId(staffId);
        when(leads.findById(leadId)).thenReturn(Optional.of(leadNoCustomer));
        assertThatThrownBy(() -> service.confirm(requestId, cmd))
                .isInstanceOf(CustomerTestDriveRequestException.class)
                .satisfies(ex -> {
                    var e = (CustomerTestDriveRequestException) ex;
                    assertThat(e.getStatus()).isEqualTo(422);
                    assertThat(e.getCode()).isEqualTo("CUSTOMER_LINK_REQUIRED");
                });

        // 2. Customer exists but customer.userId is null -> 422 CUSTOMER_LINK_REQUIRED
        Lead leadWithCustomer = new Lead();
        leadWithCustomer.setCustomerId(customerId);
        leadWithCustomer.setAssignedSalesStaffId(staffId);
        when(leads.findById(leadId)).thenReturn(Optional.of(leadWithCustomer));
        when(customers.lockById(customerId)).thenReturn(Optional.of(linkedCustomer(customerId, null)));
        assertThatThrownBy(() -> service.confirm(requestId, cmd))
                .isInstanceOf(CustomerTestDriveRequestException.class)
                .satisfies(ex -> {
                    var e = (CustomerTestDriveRequestException) ex;
                    assertThat(e.getStatus()).isEqualTo(422);
                    assertThat(e.getCode()).isEqualTo("CUSTOMER_LINK_REQUIRED");
                });

        // 3. Customer.userId belongs to different user -> 422 CUSTOMER_MISMATCH
        when(customers.lockById(customerId)).thenReturn(Optional.of(linkedCustomer(customerId, otherUserId)));
        assertThatThrownBy(() -> service.confirm(requestId, cmd))
                .isInstanceOf(CustomerTestDriveRequestException.class)
                .satisfies(ex -> {
                    var e = (CustomerTestDriveRequestException) ex;
                    assertThat(e.getStatus()).isEqualTo(422);
                    assertThat(e.getCode()).isEqualTo("CUSTOMER_MISMATCH");
                });

        verifyNoInteractions(testDriveService);

        // 4. Customer.userId matches request.customerUserId -> confirm succeeds and backfills req.customerId
        when(customers.lockById(customerId)).thenReturn(Optional.of(linkedCustomer(customerId, customerUserId)));
        TestDriveResponse createdResponse = new TestDriveResponse(
                appointmentId, leadId, customerId, null, staffId, "MR2KUAAG4N0040869",
                futureStartVn, "https://example.com/dl.jpg", TestDriveStatus.SCHEDULED,
                null, futureEndVn, OffsetDateTime.now(clock), 1, "Camry", 12, "2.5HV");
        when(testDriveService.create(any())).thenReturn(createdResponse);

        TestDriveAppointment linked = new TestDriveAppointment();
        ReflectionTestUtils.setField(linked, "id", appointmentId);
        linked.setStatus(TestDriveStatus.SCHEDULED);
        linked.setAppointmentDate(futureStartVn);
        linked.setVin("MR2KUAAG4N0040869");
        linked.setSalesStaffId(staffId);
        when(appointments.findById(appointmentId)).thenReturn(Optional.of(linked));

        var confirmed = service.confirm(requestId, cmd);
        assertThat(confirmed.status()).isEqualTo(CustomerTestDriveRequestStatus.CONFIRMED);
        assertThat(confirmed.customerId()).isEqualTo(customerId);
        assertThat(confirmed.appointmentId()).isEqualTo(appointmentId);
        assertThat(confirmed.appointmentStatus()).isEqualTo(TestDriveStatus.SCHEDULED);

        var order = inOrder(locks, customers, testDriveService, requests);
        order.verify(locks).acquire("ctdr:confirm:" + requestId);
        order.verify(customers).lockById(customerId);
        order.verify(testDriveService).create(any());
        order.verify(requests).saveAndFlush(any());
    }

    @Test
    void confirmRetryDoesNotCreateDuplicateAppointment() {
        when(actors.current()).thenReturn(new CurrentActor(managerId, Set.of("SALES_MANAGER")));
        CustomerTestDriveRequest confirmed = pendingRequest(customerId);
        confirmed.setStatus(CustomerTestDriveRequestStatus.CONFIRMED);
        confirmed.setAppointmentId(appointmentId);
        when(requests.lockById(requestId)).thenReturn(Optional.of(confirmed));

        var retrySame = service.confirm(requestId, new ConfirmCommand(appointmentId, null, null, null, null));
        assertThat(retrySame.appointmentId()).isEqualTo(appointmentId);
        verifyNoInteractions(testDriveService);

        assertThatThrownBy(() -> service.confirm(
                requestId, new ConfirmCommand(null, leadId, "MR2KUAAG4N0040869", futureStartVn, "https://x/dl.jpg")))
                .isInstanceOf(CustomerTestDriveRequestException.class)
                .extracting("code").isEqualTo("REQUEST_ALREADY_CONFIRMED");
    }

    @Test
    void confirmPropagatesTestDriveServiceFailureWithoutConfirmingRequest() {
        when(actors.current()).thenReturn(new CurrentActor(managerId, Set.of("SALES_MANAGER")));
        CustomerTestDriveRequest req = pendingRequest(customerId);
        when(requests.lockById(requestId)).thenReturn(Optional.of(req));
        when(customers.lockById(customerId)).thenReturn(Optional.of(linkedCustomer(customerId, customerUserId)));

        Lead validLead = new Lead();
        validLead.setCustomerId(customerId);
        validLead.setAssignedSalesStaffId(staffId);
        when(leads.findById(leadId)).thenReturn(Optional.of(validLead));
        when(testDriveService.create(any())).thenThrow(new TestDriveException(409, "TEST_DRIVE_CONFLICT"));

        assertThatThrownBy(() -> service.confirm(
                requestId, new ConfirmCommand(null, leadId, "MR2KUAAG4N0040869", futureStartVn, "https://x/dl.jpg")))
                .isInstanceOf(TestDriveException.class)
                .extracting("code").isEqualTo("TEST_DRIVE_CONFLICT");
        verify(requests, never()).saveAndFlush(any());
    }

    @Test
    @SuppressWarnings("unchecked")
    void listForSalesFetchesAppointmentStatusFromTestDriveAppointments() {
        when(actors.current()).thenReturn(new CurrentActor(managerId, Set.of("SALES_MANAGER")));
        CustomerTestDriveRequest req = pendingRequest(customerId);
        req.setStatus(CustomerTestDriveRequestStatus.CONFIRMED);
        req.setAppointmentId(appointmentId);
        when(requests.findAll(any(Specification.class), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(req)));

        TestDriveAppointment appt = new TestDriveAppointment();
        ReflectionTestUtils.setField(appt, "id", appointmentId);
        appt.setStatus(TestDriveStatus.SCHEDULED);
        appt.setAppointmentDate(futureStartVn);
        appt.setVin("MR2KUAAG4N0040869");
        appt.setSalesStaffId(staffId);
        when(appointments.findAllById(Set.of(appointmentId))).thenReturn(List.of(appt));

        var page = service.listForSales(null, null, false, 1, 20);
        assertThat(page.data()).hasSize(1);
        assertThat(page.data().get(0).appointmentStatus()).isEqualTo(TestDriveStatus.SCHEDULED);
    }
}
