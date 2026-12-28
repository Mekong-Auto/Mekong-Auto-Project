package com.mekong.sales.service;

import com.mekong.sales.client.SalesStaffDirectory;
import com.mekong.sales.dto.request.CreateTestDriveRequest;
import com.mekong.sales.dto.response.ApiResponse;
import com.mekong.sales.dto.response.PaginationMeta;
import com.mekong.sales.dto.response.TestDriveResponse;
import com.mekong.sales.entity.Customer;
import com.mekong.sales.entity.CustomerTestDriveRequest;
import com.mekong.sales.entity.CustomerTestDriveRequestStatus;
import com.mekong.sales.entity.Lead;
import com.mekong.sales.entity.TestDriveAppointment;
import com.mekong.sales.entity.TestDriveStatus;
import com.mekong.sales.exception.CustomerTestDriveRequestException;
import com.mekong.sales.repository.CustomerRepository;
import com.mekong.sales.repository.CustomerTestDriveRequestRepository;
import com.mekong.sales.repository.CustomerTestDriveRequestSpecifications;
import com.mekong.sales.repository.LeadRepository;
import com.mekong.sales.repository.TestDriveLockRepository;
import com.mekong.sales.repository.TestDriveRepository;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.security.CurrentActorProvider;
import jakarta.persistence.EntityManager;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

@Service
public class CustomerTestDriveRequestService {
    public static final ZoneId HO_CHI_MINH_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final int MIN_SLOT_MINUTES = 15;
    private static final int MAX_SLOT_MINUTES = 240;
    private static final int MAX_IDEMPOTENCY_KEY_LENGTH = 128;
    private static final int MAX_NAME_LENGTH = 160;
    private static final int MAX_PHONE_LENGTH = 20;
    private static final int MAX_EMAIL_LENGTH = 128;
    private static final int MAX_MODEL_CODE_LENGTH = 64;
    private static final int MAX_TRIM_ID_LENGTH = 64;
    private static final int MAX_TRIM_NAME_LENGTH = 160;
    private static final int MAX_LOCATION_LENGTH = 255;
    private static final int MAX_NOTES_LENGTH = 1000;
    private static final int MAX_REASON_LENGTH = 500;

    private static final Pattern PHONE_PATTERN = Pattern.compile("^[0-9+][0-9\\s.-]{7,18}[0-9]$");
    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$");
    private static final Pattern TRIM_ID_PATTERN = Pattern.compile("^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$");

    private final CustomerTestDriveRequestRepository requests;
    private final CustomerRepository customers;
    private final LeadRepository leads;
    private final TestDriveRepository appointments;
    private final TestDriveService testDriveService;
    private final TestDriveLockRepository locks;
    private final CustomerTestDriveRequestCodeGenerator codeGenerator;
    private final CurrentActorProvider actors;
    private final ObjectProvider<SalesStaffDirectory> salesStaff;
    private final Clock clock;
    private final EntityManager entityManager;
    private final TransactionTemplate writes;

    public CustomerTestDriveRequestService(
            CustomerTestDriveRequestRepository requests,
            CustomerRepository customers,
            LeadRepository leads,
            TestDriveRepository appointments,
            TestDriveService testDriveService,
            TestDriveLockRepository locks,
            CustomerTestDriveRequestCodeGenerator codeGenerator,
            CurrentActorProvider actors,
            ObjectProvider<SalesStaffDirectory> salesStaff,
            Clock clock,
            EntityManager entityManager,
            PlatformTransactionManager transactions) {
        this.requests = requests;
        this.customers = customers;
        this.leads = leads;
        this.appointments = appointments;
        this.testDriveService = testDriveService;
        this.locks = locks;
        this.codeGenerator = codeGenerator;
        this.actors = actors;
        this.salesStaff = salesStaff;
        this.clock = clock;
        this.entityManager = entityManager;
        this.writes = new TransactionTemplate(transactions);
        this.writes.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
    }

    public record CreateCommand(
            String contactFullName,
            String contactPhone,
            String contactEmail,
            String modelCode,
            String trimId,
            String trimName,
            OffsetDateTime preferredStartAt,
            OffsetDateTime preferredEndAt,
            String location,
            String notes) { }

    public record ConfirmCommand(
            UUID existingAppointmentId,
            UUID leadId,
            String vin,
            OffsetDateTime appointmentDate,
            String licenseImageUrl) { }

    public record RequestResponse(
            UUID requestId,
            String requestCode,
            UUID customerUserId,
            UUID customerId,
            String contactFullName,
            String contactPhone,
            String contactEmail,
            String modelCode,
            String trimId,
            String trimName,
            OffsetDateTime preferredStartAt,
            OffsetDateTime preferredEndAt,
            String location,
            String notes,
            CustomerTestDriveRequestStatus status,
            UUID assignedSalesStaffId,
            UUID assignedBy,
            OffsetDateTime assignedAt,
            UUID handledBy,
            OffsetDateTime handledAt,
            String rejectionReason,
            String cancellationReason,
            UUID appointmentId,
            TestDriveStatus appointmentStatus,
            OffsetDateTime appointmentDate,
            String appointmentVin,
            UUID appointmentSalesStaffId,
            long version,
            OffsetDateTime createdAt,
            OffsetDateTime updatedAt) { }

    public RequestResponse createForCustomer(CreateCommand command, String rawIdempotencyKey) {
        CurrentActor actor = requireCustomerActor();
        String idempotencyKey = requireIdempotencyKey(rawIdempotencyKey);
        NormalizedCreate payload = validateCreateFormat(command);
        String payloadHash = computePayloadHash(payload);

        CustomerTestDriveRequest saved = writes.execute(tx -> {
            locks.configureTimeout();
            locks.acquire("ctdr:idem:" + actor.userId() + ":" + idempotencyKey);
            var existing = requests.findByCustomerUserIdAndIdempotencyKey(actor.userId(), idempotencyKey);
            if (existing.isPresent()) {
                CustomerTestDriveRequest found = existing.get();
                if (!Objects.equals(found.getRequestPayloadHash(), payloadHash)) {
                    throw new CustomerTestDriveRequestException(409, "IDEMPOTENCY_KEY_CONFLICT");
                }
                return found;
            }

            validatePreferredStartInFuture(payload.preferredStartAt());
            UUID linkedCustomerId = customers.findCustomerIdByUserId(actor.userId()).orElse(null);
            int vnYear = ZonedDateTime.now(clock).withZoneSameInstant(HO_CHI_MINH_ZONE).getYear();
            String code = codeGenerator.next(vnYear, 0).value();

            var entity = new CustomerTestDriveRequest();
            entity.setRequestCode(code);
            entity.setCustomerUserId(actor.userId());
            entity.setCustomerId(linkedCustomerId);
            entity.setContactFullName(payload.contactFullName());
            entity.setContactPhone(payload.contactPhone());
            entity.setContactEmail(payload.contactEmail());
            entity.setModelCode(payload.modelCode());
            entity.setTrimId(payload.trimId());
            entity.setTrimName(payload.trimName());
            entity.setPreferredStartAt(payload.preferredStartAt());
            entity.setPreferredEndAt(payload.preferredEndAt());
            entity.setLocation(payload.location());
            entity.setNotes(payload.notes());
            entity.setStatus(CustomerTestDriveRequestStatus.PENDING);
            entity.setIdempotencyKey(idempotencyKey);
            entity.setRequestPayloadHash(payloadHash);
            return saveAndRefresh(entity);
        });
        return toResponse(saved, loadAppointment(saved.getAppointmentId()));
    }

    @Transactional(readOnly = true)
    public ApiResponse<List<RequestResponse>> listForCustomer(
            CustomerTestDriveRequestStatus status,
            int page,
            int pageSize) {
        CurrentActor actor = requireCustomerActor();
        Pageable pageable = PageRequest.of(Math.max(page, 1) - 1, Math.min(Math.max(pageSize, 1), 100),
                Sort.by(Sort.Direction.DESC, "createdAt"));
        Page<CustomerTestDriveRequest> result = status == null
                ? requests.findByCustomerUserIdOrderByCreatedAtDesc(actor.userId(), pageable)
                : requests.findByCustomerUserIdAndStatusOrderByCreatedAtDesc(actor.userId(), status, pageable);
        return toPagedResponse(result);
    }

    @Transactional(readOnly = true)
    public RequestResponse getForCustomer(UUID requestId) {
        CurrentActor actor = requireCustomerActor();
        CustomerTestDriveRequest found = requests.findByIdAndCustomerUserId(requestId, actor.userId())
                .orElseThrow(() -> new CustomerTestDriveRequestException(404, "CUSTOMER_TEST_DRIVE_REQUEST_NOT_FOUND"));
        return toResponse(found, loadAppointment(found.getAppointmentId()));
    }

    public RequestResponse cancelForCustomer(UUID requestId, String rawReason) {
        CurrentActor actor = requireCustomerActor();
        String reason = normalizeOptionalText(rawReason, MAX_REASON_LENGTH, "INVALID_CANCELLATION_REASON");
        CustomerTestDriveRequest saved = writes.execute(tx -> {
            locks.configureTimeout();
            CustomerTestDriveRequest req = requests.lockByIdAndCustomerUserId(requestId, actor.userId())
                    .orElseThrow(() -> new CustomerTestDriveRequestException(
                            404, "CUSTOMER_TEST_DRIVE_REQUEST_NOT_FOUND"));
            if (req.getStatus() != CustomerTestDriveRequestStatus.PENDING) {
                throw new CustomerTestDriveRequestException(422, "REQUEST_NOT_CANCELLABLE",
                        Map.of("status", req.getStatus().name()));
            }
            req.setStatus(CustomerTestDriveRequestStatus.CANCELLED);
            req.setCancellationReason(reason);
            req.setHandledBy(actor.userId());
            req.setHandledAt(nowUtc());
            return saveAndRefresh(req);
        });
        return toResponse(saved, null);
    }

    @Transactional(readOnly = true)
    public ApiResponse<List<RequestResponse>> listForSales(
            CustomerTestDriveRequestStatus status,
            UUID assignedSalesStaffId,
            boolean unassignedOnly,
            int page,
            int pageSize) {
        CurrentActor actor = requireSalesActor();
        boolean isManager = isSalesManager(actor);
        UUID effectiveStaffFilter = assignedSalesStaffId;
        if (!isManager) {
            if (unassignedOnly || (assignedSalesStaffId != null && !Objects.equals(assignedSalesStaffId, actor.userId()))) {
                throw new AccessDeniedException("Sales staff can only view assigned requests");
            }
            effectiveStaffFilter = actor.userId();
        }
        Pageable pageable = PageRequest.of(Math.max(page, 1) - 1, Math.min(Math.max(pageSize, 1), 100),
                Sort.by(Sort.Direction.DESC, "createdAt"));
        Page<CustomerTestDriveRequest> result = requests.findAll(
                CustomerTestDriveRequestSpecifications.filterForSales(
                        status, effectiveStaffFilter, isManager && unassignedOnly),
                pageable);
        return toPagedResponse(result);
    }

    @Transactional(readOnly = true)
    public RequestResponse getForSales(UUID requestId) {
        CurrentActor actor = requireSalesActor();
        CustomerTestDriveRequest found = (isSalesManager(actor)
                ? requests.findById(requestId)
                : requests.findByIdAndAssignedSalesStaffId(requestId, actor.userId()))
                .orElseThrow(() -> new CustomerTestDriveRequestException(404, "CUSTOMER_TEST_DRIVE_REQUEST_NOT_FOUND"));
        return toResponse(found, loadAppointment(found.getAppointmentId()));
    }

    public RequestResponse assign(UUID requestId, UUID salesStaffId) {
        CurrentActor actor = requireSalesManagerActor();
        if (salesStaffId == null) {
            throw new CustomerTestDriveRequestException(400, "SALES_STAFF_ID_REQUIRED");
        }
        validateActiveSalesStaff(salesStaffId);

        CustomerTestDriveRequest saved = writes.execute(tx -> {
            locks.configureTimeout();
            CustomerTestDriveRequest req = requests.lockById(requestId)
                    .orElseThrow(() -> new CustomerTestDriveRequestException(
                            404, "CUSTOMER_TEST_DRIVE_REQUEST_NOT_FOUND"));
            if (req.getStatus() != CustomerTestDriveRequestStatus.PENDING) {
                throw new CustomerTestDriveRequestException(422, "REQUEST_NOT_ASSIGNABLE",
                        Map.of("status", req.getStatus().name()));
            }
            if (Objects.equals(req.getAssignedSalesStaffId(), salesStaffId)) {
                return req;
            }
            req.setAssignedSalesStaffId(salesStaffId);
            req.setAssignedBy(actor.userId());
            req.setAssignedAt(nowUtc());
            return saveAndRefresh(req);
        });
        return toResponse(saved, loadAppointment(saved.getAppointmentId()));
    }

    public RequestResponse reject(UUID requestId, String rawReason) {
        CurrentActor actor = requireSalesActor();
        String reason = requireTrimmedText(rawReason, MAX_REASON_LENGTH, "REJECTION_REASON_REQUIRED",
                "INVALID_REJECTION_REASON");
        boolean isManager = isSalesManager(actor);

        CustomerTestDriveRequest saved = writes.execute(tx -> {
            locks.configureTimeout();
            CustomerTestDriveRequest req = (isManager
                    ? requests.lockById(requestId)
                    : requests.lockByIdAndAssignedSalesStaffId(requestId, actor.userId()))
                    .orElseThrow(() -> new CustomerTestDriveRequestException(
                            404, "CUSTOMER_TEST_DRIVE_REQUEST_NOT_FOUND"));
            if (req.getStatus() != CustomerTestDriveRequestStatus.PENDING) {
                throw new CustomerTestDriveRequestException(422, "REQUEST_NOT_REJECTABLE",
                        Map.of("status", req.getStatus().name()));
            }
            req.setStatus(CustomerTestDriveRequestStatus.REJECTED);
            req.setRejectionReason(reason);
            req.setHandledBy(actor.userId());
            req.setHandledAt(nowUtc());
            return saveAndRefresh(req);
        });
        return toResponse(saved, null);
    }

    public RequestResponse confirm(UUID requestId, ConfirmCommand command) {
        CurrentActor actor = requireSalesActor();
        if (command == null) {
            throw new CustomerTestDriveRequestException(400, "CONFIRM_COMMAND_REQUIRED");
        }
        boolean isManager = isSalesManager(actor);
        boolean linkExisting = command.existingAppointmentId() != null;
        if (!linkExisting) {
            validateNewAppointmentCommand(command);
        }

        CustomerTestDriveRequest saved = writes.execute(tx -> {
            locks.configureTimeout();
            locks.acquire("ctdr:confirm:" + requestId);
            CustomerTestDriveRequest req = (isManager
                    ? requests.lockById(requestId)
                    : requests.lockByIdAndAssignedSalesStaffId(requestId, actor.userId()))
                    .orElseThrow(() -> new CustomerTestDriveRequestException(
                            404, "CUSTOMER_TEST_DRIVE_REQUEST_NOT_FOUND"));

            if (req.getStatus() == CustomerTestDriveRequestStatus.CONFIRMED) {
                if (linkExisting && Objects.equals(req.getAppointmentId(), command.existingAppointmentId())) {
                    return req;
                }
                throw new CustomerTestDriveRequestException(409, "REQUEST_ALREADY_CONFIRMED");
            }
            if (req.getStatus() != CustomerTestDriveRequestStatus.PENDING) {
                throw new CustomerTestDriveRequestException(422, "REQUEST_NOT_CONFIRMABLE",
                        Map.of("status", req.getStatus().name()));
            }

            UUID appointmentId;
            if (linkExisting) {
                appointmentId = linkExistingAppointment(req, command.existingAppointmentId(), actor, isManager);
            } else {
                appointmentId = createAndLinkAppointment(req, command, actor, isManager);
            }

            req.setStatus(CustomerTestDriveRequestStatus.CONFIRMED);
            req.setAppointmentId(appointmentId);
            req.setHandledBy(actor.userId());
            req.setHandledAt(nowUtc());
            return saveAndRefresh(req);
        });
        return toResponse(saved, loadAppointment(saved.getAppointmentId()));
    }

    private UUID linkExistingAppointment(
            CustomerTestDriveRequest req,
            UUID appointmentId,
            CurrentActor actor,
            boolean isManager) {
        TestDriveAppointment appointment = (isManager
                ? appointments.lockById(appointmentId)
                : appointments.lockByIdAndOwner(appointmentId, actor.userId()))
                .orElseThrow(() -> new CustomerTestDriveRequestException(404, "TEST_DRIVE_NOT_FOUND"));

        if (appointment.getStatus() != TestDriveStatus.SCHEDULED) {
            throw new CustomerTestDriveRequestException(422, "APPOINTMENT_NOT_LINKABLE",
                    Map.of("status", appointment.getStatus().name()));
        }
        if (requests.existsByAppointmentId(appointmentId)) {
            throw new CustomerTestDriveRequestException(409, "APPOINTMENT_ALREADY_LINKED");
        }
        verifyAppointmentCustomerMatch(req, appointment.getCustomerId());
        if (req.getAssignedSalesStaffId() == null) {
            req.setAssignedSalesStaffId(appointment.getSalesStaffId());
            req.setAssignedBy(actor.userId());
            req.setAssignedAt(nowUtc());
        }
        return appointment.getId();
    }

    private UUID createAndLinkAppointment(
            CustomerTestDriveRequest req,
            ConfirmCommand command,
            CurrentActor actor,
            boolean isManager) {
        Lead lead = leads.findById(command.leadId())
                .orElseThrow(() -> new CustomerTestDriveRequestException(404, "LEAD_NOT_FOUND"));
        if (!isManager && !Objects.equals(lead.getAssignedSalesStaffId(), actor.userId())) {
            throw new CustomerTestDriveRequestException(404, "LEAD_NOT_FOUND");
        }
        verifyAppointmentCustomerMatch(req, lead.getCustomerId());

        var createReq = new CreateTestDriveRequest();
        createReq.setLeadId(command.leadId().toString());
        createReq.setVin(command.vin().trim());
        createReq.setAppointmentDate(command.appointmentDate());
        createReq.setLicenseImageUrl(command.licenseImageUrl().trim());

        TestDriveResponse created = testDriveService.create(createReq);
        if (req.getAssignedSalesStaffId() == null && created.salesStaffId() != null) {
            req.setAssignedSalesStaffId(created.salesStaffId());
            req.setAssignedBy(actor.userId());
            req.setAssignedAt(nowUtc());
        }
        return created.id();
    }

    private void verifyAppointmentCustomerMatch(CustomerTestDriveRequest req, UUID targetCustomerId) {
        if (targetCustomerId == null) {
            throw new CustomerTestDriveRequestException(422, "CUSTOMER_LINK_REQUIRED");
        }
        if (req.getCustomerId() != null && !Objects.equals(req.getCustomerId(), targetCustomerId)) {
            throw new CustomerTestDriveRequestException(422, "CUSTOMER_MISMATCH");
        }
        Customer target = customers.lockById(targetCustomerId)
                .orElseThrow(() -> new CustomerTestDriveRequestException(422, "CUSTOMER_LINK_REQUIRED"));
        if (target.getUserId() == null) {
            throw new CustomerTestDriveRequestException(422, "CUSTOMER_LINK_REQUIRED");
        }
        if (!Objects.equals(target.getUserId(), req.getCustomerUserId())) {
            throw new CustomerTestDriveRequestException(422, "CUSTOMER_MISMATCH");
        }
        if (req.getCustomerId() == null) {
            req.setCustomerId(targetCustomerId);
        }
    }

    private static void validateNewAppointmentCommand(ConfirmCommand command) {
        if (command.leadId() == null) {
            throw new CustomerTestDriveRequestException(400, "LEAD_ID_REQUIRED");
        }
        if (command.vin() == null || command.vin().trim().isEmpty()) {
            throw new CustomerTestDriveRequestException(400, "VIN_REQUIRED");
        }
        if (command.appointmentDate() == null) {
            throw new CustomerTestDriveRequestException(400, "APPOINTMENT_DATE_REQUIRED");
        }
        if (command.licenseImageUrl() == null || command.licenseImageUrl().trim().isEmpty()) {
            throw new CustomerTestDriveRequestException(400, "LICENSE_IMAGE_URL_REQUIRED");
        }
    }

    private void validateActiveSalesStaff(UUID userId) {
        SalesStaffDirectory directory = salesStaff == null ? null : salesStaff.getIfAvailable();
        if (directory == null) {
            throw new CustomerTestDriveRequestException(503, "IDENTITY_SERVICE_UNAVAILABLE");
        }
        if (!directory.isActiveSalesStaff(userId)) {
            throw new CustomerTestDriveRequestException(422, "INVALID_ASSIGNEE");
        }
    }

    private NormalizedCreate validateCreateFormat(CreateCommand command) {
        if (command == null) {
            throw new CustomerTestDriveRequestException(400, "INVALID_REQUEST");
        }
        String fullName = requireTrimmedText(
                command.contactFullName(), MAX_NAME_LENGTH, "CONTACT_NAME_REQUIRED", "INVALID_CONTACT_NAME");
        String phone = requireTrimmedText(
                command.contactPhone(), MAX_PHONE_LENGTH, "CONTACT_PHONE_REQUIRED", "INVALID_CONTACT_PHONE");
        if (!PHONE_PATTERN.matcher(phone).matches()) {
            throw new CustomerTestDriveRequestException(400, "INVALID_CONTACT_PHONE");
        }
        String email = normalizeOptionalText(command.contactEmail(), MAX_EMAIL_LENGTH, "INVALID_CONTACT_EMAIL");
        if (email != null && !EMAIL_PATTERN.matcher(email).matches()) {
            throw new CustomerTestDriveRequestException(400, "INVALID_CONTACT_EMAIL");
        }
        String modelCode = requireTrimmedText(
                command.modelCode(), MAX_MODEL_CODE_LENGTH, "MODEL_CODE_REQUIRED", "INVALID_MODEL_CODE");
        String trimId = normalizeOptionalText(command.trimId(), MAX_TRIM_ID_LENGTH, "INVALID_TRIM_ID");
        if (trimId != null && !TRIM_ID_PATTERN.matcher(trimId).matches()) {
            throw new CustomerTestDriveRequestException(400, "INVALID_TRIM_ID");
        }
        String trimName = normalizeOptionalText(command.trimName(), MAX_TRIM_NAME_LENGTH, "INVALID_TRIM_NAME");
        String location = requireTrimmedText(
                command.location(), MAX_LOCATION_LENGTH, "LOCATION_REQUIRED", "INVALID_LOCATION");
        String notes = normalizeOptionalText(command.notes(), MAX_NOTES_LENGTH, "INVALID_NOTES");

        OffsetDateTime start = command.preferredStartAt();
        OffsetDateTime end = command.preferredEndAt();
        if (start == null || end == null) {
            throw new CustomerTestDriveRequestException(400, "PREFERRED_TIME_REQUIRED");
        }
        ZonedDateTime startVn = start.atZoneSameInstant(HO_CHI_MINH_ZONE);
        ZonedDateTime endVn = end.atZoneSameInstant(HO_CHI_MINH_ZONE);
        if (!endVn.isAfter(startVn)) {
            throw new CustomerTestDriveRequestException(422, "INVALID_PREFERRED_TIME_RANGE");
        }
        long minutes = Duration.between(startVn, endVn).toMinutes();
        if (minutes < MIN_SLOT_MINUTES || minutes > MAX_SLOT_MINUTES
                || !startVn.toLocalDate().equals(endVn.toLocalDate())) {
            throw new CustomerTestDriveRequestException(422, "INVALID_PREFERRED_TIME_RANGE");
        }

        return new NormalizedCreate(fullName, phone, email, modelCode, trimId, trimName, start, end, location, notes);
    }

    private void validatePreferredStartInFuture(OffsetDateTime start) {
        ZonedDateTime nowVn = ZonedDateTime.now(clock).withZoneSameInstant(HO_CHI_MINH_ZONE);
        ZonedDateTime startVn = start.atZoneSameInstant(HO_CHI_MINH_ZONE);
        if (!startVn.isAfter(nowVn)) {
            throw new CustomerTestDriveRequestException(422, "PREFERRED_TIME_IN_PAST");
        }
    }

    private static String requireIdempotencyKey(String rawKey) {
        if (rawKey == null || rawKey.isBlank()) {
            throw new CustomerTestDriveRequestException(400, "IDEMPOTENCY_KEY_REQUIRED");
        }
        String trimmed = rawKey.trim();
        if (trimmed.length() > MAX_IDEMPOTENCY_KEY_LENGTH) {
            throw new CustomerTestDriveRequestException(400, "INVALID_IDEMPOTENCY_KEY");
        }
        return trimmed;
    }

    private static String requireTrimmedText(String value, int maxLength, String requiredCode, String invalidCode) {
        if (value == null || value.isBlank()) {
            throw new CustomerTestDriveRequestException(400, requiredCode);
        }
        String trimmed = value.trim();
        if (trimmed.length() > maxLength) {
            throw new CustomerTestDriveRequestException(400, invalidCode);
        }
        return trimmed;
    }

    private static String normalizeOptionalText(String value, int maxLength, String invalidCode) {
        if (value == null || value.isBlank()) {
            return null;
        }
        String trimmed = value.trim();
        if (trimmed.length() > maxLength) {
            throw new CustomerTestDriveRequestException(400, invalidCode);
        }
        return trimmed;
    }

    private static String computePayloadHash(NormalizedCreate payload) {
        StringBuilder sb = new StringBuilder(256);
        appendField(sb, payload.contactFullName());
        appendField(sb, payload.contactPhone());
        appendField(sb, payload.contactEmail());
        appendField(sb, payload.modelCode());
        appendField(sb, payload.trimId());
        appendField(sb, payload.trimName());
        appendField(sb, payload.preferredStartAt().toInstant().toString());
        appendField(sb, payload.preferredEndAt().toInstant().toString());
        appendField(sb, payload.location());
        appendField(sb, payload.notes());
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(sb.toString().getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }

    private static void appendField(StringBuilder sb, String value) {
        if (value == null) {
            sb.append("-1;");
        } else {
            sb.append(value.length()).append(':').append(value).append(';');
        }
    }

    private CustomerTestDriveRequest saveAndRefresh(CustomerTestDriveRequest entity) {
        CustomerTestDriveRequest saved = requests.saveAndFlush(entity);
        entityManager.refresh(saved);
        return saved;
    }

    private TestDriveAppointment loadAppointment(UUID appointmentId) {
        return appointmentId == null ? null : appointments.findById(appointmentId).orElse(null);
    }

    private ApiResponse<List<RequestResponse>> toPagedResponse(Page<CustomerTestDriveRequest> page) {
        Set<UUID> appointmentIds = page.getContent().stream()
                .map(CustomerTestDriveRequest::getAppointmentId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        Map<UUID, TestDriveAppointment> appointmentMap = appointmentIds.isEmpty()
                ? Map.of()
                : appointments.findAllById(appointmentIds).stream()
                        .collect(Collectors.toMap(TestDriveAppointment::getId, Function.identity()));
        List<RequestResponse> items = page.getContent().stream()
                .map(r -> toResponse(r, r.getAppointmentId() == null ? null : appointmentMap.get(r.getAppointmentId())))
                .toList();
        return new ApiResponse<>(items, null,
                new PaginationMeta(page.getNumber() + 1, page.getSize(), page.getTotalElements(), page.getTotalPages()));
    }

    private static RequestResponse toResponse(CustomerTestDriveRequest r, TestDriveAppointment appointment) {
        return new RequestResponse(
                r.getId(),
                r.getRequestCode(),
                r.getCustomerUserId(),
                r.getCustomerId(),
                r.getContactFullName(),
                r.getContactPhone(),
                r.getContactEmail(),
                r.getModelCode(),
                r.getTrimId(),
                r.getTrimName(),
                r.getPreferredStartAt(),
                r.getPreferredEndAt(),
                r.getLocation(),
                r.getNotes(),
                r.getStatus(),
                r.getAssignedSalesStaffId(),
                r.getAssignedBy(),
                r.getAssignedAt(),
                r.getHandledBy(),
                r.getHandledAt(),
                r.getRejectionReason(),
                r.getCancellationReason(),
                r.getAppointmentId(),
                appointment == null ? null : appointment.getStatus(),
                appointment == null ? null : appointment.getAppointmentDate(),
                appointment == null ? null : appointment.getVin(),
                appointment == null ? null : appointment.getSalesStaffId(),
                r.getVersion(),
                r.getCreatedAt(),
                r.getUpdatedAt());
    }

    private CurrentActor requireCustomerActor() {
        CurrentActor actor = actors.current();
        if (!actor.roles().contains("CUSTOMER")) {
            throw new AccessDeniedException("CUSTOMER role required");
        }
        return actor;
    }

    private CurrentActor requireSalesActor() {
        CurrentActor actor = actors.current();
        if (!isSalesManager(actor) && !actor.roles().contains("CAR_SALES_STAFF")) {
            throw new AccessDeniedException("Sales role required");
        }
        return actor;
    }

    private CurrentActor requireSalesManagerActor() {
        CurrentActor actor = actors.current();
        if (!isSalesManager(actor)) {
            throw new AccessDeniedException("SALES_MANAGER role required");
        }
        return actor;
    }

    private static boolean isSalesManager(CurrentActor actor) {
        return actor.roles().contains("SALES_MANAGER");
    }

    private OffsetDateTime nowUtc() {
        return OffsetDateTime.now(clock).withOffsetSameInstant(ZoneOffset.UTC);
    }

    private record NormalizedCreate(
            String contactFullName,
            String contactPhone,
            String contactEmail,
            String modelCode,
            String trimId,
            String trimName,
            OffsetDateTime preferredStartAt,
            OffsetDateTime preferredEndAt,
            String location,
            String notes) { }
}
