package com.mekong.sales.service;

import com.mekong.sales.config.TestDriveProperties;
import com.mekong.sales.client.SalesStaffDirectory;
import com.mekong.sales.client.VehicleClient;
import com.mekong.sales.client.VehicleDisplayInfo;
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
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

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
    private final ObjectProvider<SalesStaffDirectory> salesStaff;
    private final ObjectProvider<LeadRescoringService> rescorer;
    private final EntityManager entityManager;
    private final TransactionTemplate writes;
    public TestDriveService(TestDriveRepository appointments, TestDriveLockRepository locks, LeadRepository leads,
            CustomerRepository customers, CurrentActorProvider actors, TestDriveMapper mapper, Clock clock, TestDriveProperties properties,
            ObjectProvider<VehicleClient> vehicleClient, EntityManager entityManager, PlatformTransactionManager transactions) {
        this(appointments, locks, leads, customers, actors, mapper, clock, properties, vehicleClient, null, null, entityManager, transactions);
    }

    public TestDriveService(TestDriveRepository appointments, TestDriveLockRepository locks, LeadRepository leads,
            CustomerRepository customers, CurrentActorProvider actors, TestDriveMapper mapper, Clock clock, TestDriveProperties properties,
            ObjectProvider<VehicleClient> vehicleClient, ObjectProvider<TestDriveLicenseImageService> licenseImages,
            EntityManager entityManager, PlatformTransactionManager transactions) {
        this(appointments, locks, leads, customers, actors, mapper, clock, properties, vehicleClient, licenseImages, null, entityManager, transactions);
    }

    public TestDriveService(TestDriveRepository appointments, TestDriveLockRepository locks, LeadRepository leads,
            CustomerRepository customers, CurrentActorProvider actors, TestDriveMapper mapper, Clock clock, TestDriveProperties properties,
            ObjectProvider<VehicleClient> vehicleClient, ObjectProvider<TestDriveLicenseImageService> licenseImages,
            ObjectProvider<SalesStaffDirectory> salesStaff,
            EntityManager entityManager, PlatformTransactionManager transactions) {
        this(appointments, locks, leads, customers, actors, mapper, clock, properties, vehicleClient, licenseImages,
                salesStaff, null, entityManager, transactions);
    }

    @org.springframework.beans.factory.annotation.Autowired
    public TestDriveService(TestDriveRepository appointments, TestDriveLockRepository locks, LeadRepository leads,
            CustomerRepository customers, CurrentActorProvider actors, TestDriveMapper mapper, Clock clock, TestDriveProperties properties,
            ObjectProvider<VehicleClient> vehicleClient, ObjectProvider<TestDriveLicenseImageService> licenseImages,
            ObjectProvider<SalesStaffDirectory> salesStaff, ObjectProvider<LeadRescoringService> rescorer,
            EntityManager entityManager, PlatformTransactionManager transactions) {
        this.appointments = appointments; this.locks = locks; this.leads = leads; this.customers = customers;
        this.actors = actors; this.mapper = mapper; this.clock = clock; this.properties = properties;
        this.vehicleClient = vehicleClient;
        this.licenseImages = licenseImages;
        this.salesStaff = salesStaff;
        this.rescorer = rescorer;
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
        return enrichVehicle(writes.execute(transaction -> {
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
            return responseWithoutVehicle(save(appointment));
        }));
    }

    private static Lead eligibleLead(Optional<Lead> result, CurrentActor actor) {
        Lead lead = result.filter(row -> !restricted(actor) || actor.userId().equals(row.getAssignedSalesStaffId()))
                .orElseThrow(LeadNotFoundException::new);
        if (lead.getAssignedSalesStaffId() == null) throw new TestDriveException(422, "LEAD_UNASSIGNED");
        if (lead.getStatus() == LeadStatus.WON || lead.getStatus() == LeadStatus.LOST) {
            throw new TestDriveException(422, "LEAD_NOT_ELIGIBLE_FOR_TEST_DRIVE");
        }
        return lead;
    }

    @Transactional(readOnly = true)
    public TestDriveResponse get(UUID id) { return enrichVehicle(responseWithoutVehicle(find(id, false))); }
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
        var vins = page.getContent().stream().map(TestDriveAppointment::getVin)
                .filter(Objects::nonNull).collect(Collectors.toSet());
        Map<String, VehicleDisplayInfo> vehicles = vehicleDisplays(vins);
        return new ApiResponse<>(page.getContent().stream().map(a -> mapper.response(a,
                a.getCustomerId() == null ? null : summaries.get(a.getCustomerId()), properties.slotMinutes(),
                vehicles.get(a.getVin()))).toList(), null,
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
            if (response != null) return enrichVehicle(response);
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
        return responseWithoutVehicle(scheduleChanged || urlChanged ? save(appointment) : appointment);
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

    public TestDriveResponse status(UUID id, TestDriveStatusRequest request) {
        TestDriveResponse updated = writes.execute(transaction -> {
            locks.configureTimeout();
            TestDriveAppointment appointment = find(id, true);
            TestDrivePolicy.transition(appointment.getStatus(), request.getStatus());
            locks.acquire("vin:" + appointment.getVin(), "staff:" + appointment.getSalesStaffId());
            appointment.setStatus(request.getStatus());
            return responseWithoutVehicle(save(appointment));
        });
        if (request.getStatus() == TestDriveStatus.COMPLETED && rescorer != null) {
            LeadRescoringService service = rescorer.getIfAvailable();
            if (service != null) {
                service.rescore(updated.leadId());
            }
        }
        return enrichVehicle(updated);
    }

    public TestDriveResponse feedback(UUID id, TestDriveFeedbackRequest request) {
        TestDriveResponse updated = writes.execute(transaction -> {
            locks.configureTimeout();
            TestDriveAppointment appointment = find(id, true);
            TestDrivePolicy.feedback(appointment.getStatus());
            if (!Objects.equals(appointment.getFeedbackNotes(), request.getFeedbackNotes())) {
                appointment.setFeedbackNotes(request.getFeedbackNotes());
                return responseWithoutVehicle(save(appointment));
            }
            return responseWithoutVehicle(appointment);
        });
        return enrichVehicle(updated);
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
    public TestDriveResponse assignment(UUID id, TestDriveAssignmentRequest request) {
        CurrentActor actor = actors.current();
        if (!actor.roles().contains("SALES_MANAGER")) {
            throw new AccessDeniedException("Only SALES_MANAGER can reassign test drive appointments");
        }
        UUID next = request.getSalesStaffId();
        validateSalesStaff(next);
        TestDriveResponse updated = writes.execute(transaction -> {
            locks.configureTimeout();
            TestDriveAppointment appointment = find(id, true);
            TestDrivePolicy.editable(appointment.getStatus());
            if (!appointment.getAppointmentDate().isAfter(now())) {
                throw new TestDriveException(422, "TEST_DRIVE_ALREADY_STARTED");
            }
            UUID previous = appointment.getSalesStaffId();
            if (Objects.equals(previous, next)) {
                return responseWithoutVehicle(appointment);
            }
            locks.acquire("vin:" + appointment.getVin(), "staff:" + previous, "staff:" + next);
            OffsetDateTime effectiveEnd = appointment.getEndAt() == null
                    ? appointment.getAppointmentDate().plusMinutes(properties.slotMinutes())
                    : appointment.getEndAt();
            if (appointments.conflictsStaff(next, appointment.getAppointmentDate(), effectiveEnd, properties.slotMinutes(), id)) {
                throw new TestDriveException(409, "TEST_DRIVE_CONFLICT", Map.of("type", "salesStaff"));
            }
            appointment.setSalesStaffId(next);
            return responseWithoutVehicle(save(appointment));
        });
        return enrichVehicle(updated);
    }

    private void validateSalesStaff(UUID userId) {
        SalesStaffDirectory directory = salesStaff == null ? null : salesStaff.getIfAvailable();
        if (directory == null) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Identity service unavailable");
        }
        if (!directory.isActiveSalesStaff(userId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Assignee must be an active user with the CAR_SALES_STAFF role");
        }
    }

    private TestDriveResponse response(TestDriveAppointment appointment) {
        return responseWithoutVehicle(appointment);
    }

    private TestDriveResponse responseWithoutVehicle(TestDriveAppointment appointment) {
        Customer customer = appointment.getCustomerId() == null
                ? null : customers.findById(appointment.getCustomerId()).orElse(null);
        return mapper.response(appointment, customer, properties.slotMinutes(), null);
    }

    private TestDriveResponse enrichVehicle(TestDriveResponse response) {
        if (response == null || response.vin() == null) return response;
        VehicleDisplayInfo info = vehicleDisplays(List.of(response.vin())).get(response.vin());
        if (info == null) return response;
        return new TestDriveResponse(response.id(), response.leadId(), response.customerId(), response.customer(),
                response.salesStaffId(), response.vin(), response.appointmentDate(), response.licenseImageUrl(),
                response.status(), response.feedbackNotes(), response.endAt(), response.createdAt(),
                info.modelId(), info.modelName(), info.variantId(), info.variantName());
    }

    private Map<String, VehicleDisplayInfo> vehicleDisplays(Collection<String> vins) {
        if (vins == null || vins.isEmpty()) return Map.of();
        VehicleClient client = vehicleClient.getIfAvailable();
        if (client == null) return Map.of();
        try {
            return client.findVehicleDisplayByVins(vins);
        } catch (TestDriveException unavailable) {
            if ("VEHICLE_SERVICE_UNAVAILABLE".equals(unavailable.getCode())) {
                return Map.of();
            }
            throw unavailable;
        }
    }
    private static boolean restricted(CurrentActor actor) {
        return !actor.roles().contains("SALES_MANAGER") && !actor.roles().contains("GENERAL_MANAGER");
    }
    private OffsetDateTime now() { return OffsetDateTime.now(clock).withOffsetSameInstant(ZoneOffset.UTC); }
}
