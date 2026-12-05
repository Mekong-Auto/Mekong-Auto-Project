package com.mekong.sales.service;

import com.mekong.sales.config.TestDriveProperties;
import com.mekong.sales.client.VehicleClient;
import jakarta.persistence.EntityManager;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import com.mekong.sales.dto.request.*;
import com.mekong.sales.dto.response.*;
import com.mekong.sales.entity.*;
import com.mekong.sales.exception.*;
import com.mekong.sales.mapper.TestDriveMapper;
import com.mekong.sales.repository.*;
import com.mekong.sales.security.*;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@EnableConfigurationProperties(TestDriveProperties.class)
public class TestDriveService {
    private final TestDriveRepository appointments;
    private final TestDriveLockRepository locks;
    private final LeadRepository leads;
    private final CustomerRepository customers;
    private final CurrentActorProvider actors;
    private final TestDriveMapper mapper;
    private final Clock clock;
    private final TestDriveProperties properties;
    private final ObjectProvider<VehicleClient> vehicleClient;
    private final ObjectProvider<TestDriveLicenseImageService> licenseImages;
    private final EntityManager entityManager;
    private final TransactionTemplate writes;
    public TestDriveService(TestDriveRepository appointments, TestDriveLockRepository locks, LeadRepository leads,
            CustomerRepository customers, CurrentActorProvider actors, TestDriveMapper mapper, Clock clock, TestDriveProperties properties,
            ObjectProvider<VehicleClient> vehicleClient, EntityManager entityManager, PlatformTransactionManager transactions) {
        this(appointments, locks, leads, customers, actors, mapper, clock, properties, vehicleClient, null, entityManager, transactions);
    }

    @org.springframework.beans.factory.annotation.Autowired
    public TestDriveService(TestDriveRepository appointments, TestDriveLockRepository locks, LeadRepository leads,
            CustomerRepository customers, CurrentActorProvider actors, TestDriveMapper mapper, Clock clock, TestDriveProperties properties,
            ObjectProvider<VehicleClient> vehicleClient, ObjectProvider<TestDriveLicenseImageService> licenseImages,
            EntityManager entityManager, PlatformTransactionManager transactions) {
        this.appointments = appointments; this.locks = locks; this.leads = leads; this.customers = customers;
        this.actors = actors; this.mapper = mapper; this.clock = clock; this.properties = properties;
        this.vehicleClient = vehicleClient;
        this.licenseImages = licenseImages;
        this.entityManager = entityManager;
        writes = new TransactionTemplate(transactions);
        writes.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
    }
    public TestDriveResponse create(CreateTestDriveRequest request) {
        CurrentActor actor = actors.current();
        Lead initialLead = eligibleLead(leads.findById(request.getLeadId()), actor);
        TestDrivePolicy.future(request.getAppointmentDate(), now());
        verifyManagedLicenseImage(initialLead.getLeadId(), request.getLicenseImageUrl());
        checkVehicle(request.getVin());
        return writes.execute(transaction -> {
            locks.configureTimeout();
            var result = restricted(actor) ? leads.lockByIdAndOwner(request.getLeadId(), actor.userId())
                    : leads.lockById(request.getLeadId());
            Lead lead = eligibleLead(result, actor);
            locks.acquire("vin:" + request.getVin(), "staff:" + lead.getAssignedSalesStaffId());
            OffsetDateTime date = request.getAppointmentDate();
            TestDrivePolicy.future(date, now());
            OffsetDateTime end = date.plusMinutes(properties.slotMinutes());
            conflict(request.getVin(), lead.getAssignedSalesStaffId(), date, end, null);

            var appointment = new TestDriveAppointment();
            appointment.setLeadId(lead.getLeadId());
            appointment.setCustomerId(lead.getCustomerId());
            appointment.setSalesStaffId(lead.getAssignedSalesStaffId());
            appointment.setVin(request.getVin());
            appointment.setAppointmentDate(date);
            appointment.setEndAt(end);
            appointment.setLicenseImageUrl(request.getLicenseImageUrl());
            appointment.setStatus(TestDriveStatus.SCHEDULED);
            return response(save(appointment));
        });
    }

    private static Lead eligibleLead(Optional<Lead> result, CurrentActor actor) {
        Lead lead = result.filter(row -> !restricted(actor) || actor.userId().equals(row.getAssignedSalesStaffId()))
                .orElseThrow(LeadNotFoundException::new);
        if (lead.getAssignedSalesStaffId() == null) throw new TestDriveException(422, "LEAD_UNASSIGNED");
        if (lead.getStatus() == LeadStatus.WON || lead.getStatus() == LeadStatus.LOST) {
            throw new TestDriveException(422, "LEAD_NOT_ELIGIBLE_FOR_TEST_DRIVE");
        }
        if (lead.getCustomerId() == null) throw new TestDriveException(422, "LEAD_WITHOUT_CUSTOMER");
        return lead;
    }

    @Transactional(readOnly = true)
    public TestDriveResponse get(UUID id) { return response(find(id, false)); }
    @Transactional(readOnly = true)
    public ApiResponse<List<TestDriveResponse>> list(TestDriveListRequest request) {
        CurrentActor actor = actors.current();
        UUID owner = restricted(actor) ? actor.userId() : null;
        if (owner != null && request.isStaffProvided()) throw new AccessDeniedException("Staff filter not allowed");
        var page = appointments.findAll(TestDriveSpecifications.filter(request, owner), request.pageable());
        var ids = page.getContent().stream().map(TestDriveAppointment::getCustomerId)
                .filter(Objects::nonNull).collect(Collectors.toSet());
        Map<UUID, Customer> summaries = ids.isEmpty() ? Map.of() : customers.findAllById(ids).stream()
                .collect(Collectors.toMap(Customer::getCustomerId, Function.identity()));
        return new ApiResponse<>(page.getContent().stream().map(a -> mapper.response(a,
                a.getCustomerId() == null ? null : summaries.get(a.getCustomerId()), properties.slotMinutes())).toList(), null,
                new PaginationMeta(page.getNumber() + 1, page.getSize(), page.getTotalElements(), page.getTotalPages()));
    }
    public TestDriveResponse patch(UUID id, PatchTestDriveRequest request) {
        for (int attempt = 0; attempt <= 2; attempt++) {
            var snapshot = find(id, false);
            TestDrivePolicy.editable(snapshot.getStatus());
            if (request.hasField("licenseImageUrl") && !Objects.equals(request.getLicenseImageUrl(), snapshot.getLicenseImageUrl())) {
                verifyManagedLicenseImage(snapshot.getLeadId(), request.getLicenseImageUrl());
            }
            var requested = schedule(snapshot, request);
            String checkedVin = null;
            if (requested.differsFrom(snapshot)) {
                TestDrivePolicy.future(requested.start(), now());
                checkVehicle(requested.vin());
                checkedVin = requested.vin();
            }
            String validatedVin = checkedVin;
            TestDriveResponse response = writes.execute(transaction -> patchLocked(id, request, validatedVin));
            if (response != null) return response;
        }
        throw new TestDriveException(409, "TEST_DRIVE_CONCURRENT_CHANGE");
    }

    private TestDriveResponse patchLocked(UUID id, PatchTestDriveRequest request, String validatedVin) {
        locks.configureTimeout();
        var appointment = find(id, true);
        TestDrivePolicy.editable(appointment.getStatus());
        var requested = schedule(appointment, request);
        boolean scheduleChanged = requested.differsFrom(appointment);
        if (scheduleChanged) {
            // Retry outside the transaction if the VIN inherited from the locked row was not checked.
            if (!requested.vin().equals(validatedVin)) return null;
            locks.acquire("vin:" + appointment.getVin(), "vin:" + requested.vin(), "staff:" + appointment.getSalesStaffId());
            TestDrivePolicy.future(requested.start(), now());
            OffsetDateTime end = requested.start().plusMinutes(properties.slotMinutes());
            conflict(requested.vin(), appointment.getSalesStaffId(), requested.start(), end, id);
            appointment.setVin(requested.vin());
            appointment.setAppointmentDate(requested.start());
            appointment.setEndAt(end);
        }
        boolean urlChanged = request.hasField("licenseImageUrl") && !request.getLicenseImageUrl().equals(appointment.getLicenseImageUrl());
        if (urlChanged) appointment.setLicenseImageUrl(request.getLicenseImageUrl());
        return response(scheduleChanged || urlChanged ? save(appointment) : appointment);
    }

    private record Schedule(String vin, OffsetDateTime start) {
        boolean differsFrom(TestDriveAppointment appointment) {
            return !vin.equals(appointment.getVin()) || !start.isEqual(appointment.getAppointmentDate());
        }
    }

    private static Schedule schedule(TestDriveAppointment appointment, PatchTestDriveRequest request) {
        return new Schedule(request.hasField("vin") ? request.getVin() : appointment.getVin(),
                request.hasField("appointmentDate") ? request.getAppointmentDate() : appointment.getAppointmentDate());
    }

    private void verifyManagedLicenseImage(UUID leadId, String licenseImageUrl) {
        TestDriveLicenseImageService imageService = licenseImages == null ? null : licenseImages.getIfAvailable();
        if (imageService != null) {
            imageService.verifyManagedImageIfApplicable(leadId, licenseImageUrl);
        }
    }

    private void checkVehicle(String vin) {
        VehicleClient client = vehicleClient.getIfAvailable();
        if (client == null) throw TestDriveException.vehicleUnavailable();
        TestDrivePolicy.vehicleAvailable(client.findByVin(vin)
                .orElseThrow(() -> new TestDriveException(404, "VEHICLE_NOT_FOUND")));
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public TestDriveResponse status(UUID id, TestDriveStatusRequest request) {
        locks.configureTimeout();
        TestDriveAppointment appointment = find(id, true);
        TestDrivePolicy.transition(appointment.getStatus(), request.getStatus());
        locks.acquire("vin:" + appointment.getVin(), "staff:" + appointment.getSalesStaffId());
        appointment.setStatus(request.getStatus());
        return response(save(appointment));
    }
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public TestDriveResponse feedback(UUID id, TestDriveFeedbackRequest request) {
        locks.configureTimeout();
        TestDriveAppointment appointment = find(id, true);
        TestDrivePolicy.feedback(appointment.getStatus());
        if (!Objects.equals(appointment.getFeedbackNotes(), request.getFeedbackNotes())) {
            appointment.setFeedbackNotes(request.getFeedbackNotes());
            return response(save(appointment));
        }
        return response(appointment);
    }
    private TestDriveAppointment save(TestDriveAppointment appointment) {
        var saved = appointments.saveAndFlush(appointment);
        entityManager.refresh(saved);
        return saved;
    }

    private void conflict(String vin, UUID staff, OffsetDateTime start, OffsetDateTime end, UUID excluded) {
        if (appointments.conflictsVin(vin, start, end, properties.slotMinutes(), excluded)) {
            throw new TestDriveException(409, "TEST_DRIVE_CONFLICT", Map.of("type", "vin"));
        }
        if (appointments.conflictsStaff(staff, start, end, properties.slotMinutes(), excluded)) {
            throw new TestDriveException(409, "TEST_DRIVE_CONFLICT", Map.of("type", "salesStaff"));
        }
    }
    private TestDriveAppointment find(UUID id, boolean lock) {
        CurrentActor actor = actors.current();
        return (restricted(actor) ? (lock ? appointments.lockByIdAndOwner(id, actor.userId()) : appointments.findByIdAndSalesStaffId(id, actor.userId()))
                : (lock ? appointments.lockById(id) : appointments.findById(id)))
                .orElseThrow(() -> new TestDriveException(404, "TEST_DRIVE_NOT_FOUND"));
    }
    private TestDriveResponse response(TestDriveAppointment appointment) {
        Customer customer = appointment.getCustomerId() == null
                ? null : customers.findById(appointment.getCustomerId()).orElse(null);
        return mapper.response(appointment, customer, properties.slotMinutes());
    }
    private static boolean restricted(CurrentActor actor) {
        return !actor.roles().contains("SALES_MANAGER") && !actor.roles().contains("GENERAL_MANAGER");
    }
    private OffsetDateTime now() { return OffsetDateTime.now(clock).withOffsetSameInstant(ZoneOffset.UTC); }
}
