package com.mekong.workshop.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.config.WorkshopCustomerIdentity;
import com.mekong.workshop.dto.ReceptionAppointmentLookupDTO;
import com.mekong.workshop.dto.ReceptionCancelRequest;
import com.mekong.workshop.dto.ReceptionCheckInRequest;
import com.mekong.workshop.dto.ReceptionDiagnosisRequest;
import com.mekong.workshop.dto.ReceptionHistoryDTO;
import com.mekong.workshop.dto.ReceptionItemApprovalRequest;
import com.mekong.workshop.dto.ReceptionItemCreateRequest;
import com.mekong.workshop.dto.ReceptionItemDTO;
import com.mekong.workshop.dto.ReceptionListItemDTO;
import com.mekong.workshop.dto.ReceptionListResponseDTO;
import com.mekong.workshop.dto.ReceptionPhotoDTO;
import com.mekong.workshop.dto.ReceptionPreliminaryDiagnosisRequest;
import com.mekong.workshop.dto.ReceptionReceiveRequest;
import com.mekong.workshop.dto.ReceptionResponseDTO;
import com.mekong.workshop.dto.ReceptionVehicleUpdateRequest;
import com.mekong.workshop.dto.ReceptionWalkInRequest;
import com.mekong.workshop.entity.Appointment;
import com.mekong.workshop.entity.AppointmentHistory;
import com.mekong.workshop.entity.AppointmentItem;
import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.MaintenancePackage;
import com.mekong.workshop.entity.Reception;
import com.mekong.workshop.entity.ReceptionIntakePhoto;
import com.mekong.workshop.entity.ReceptionStatusHistory;
import com.mekong.workshop.entity.ServiceOperation;
import com.mekong.workshop.entity.ServiceRequestItem;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.repository.AppointmentHistoryRepository;
import com.mekong.workshop.repository.AppointmentItemRepository;
import com.mekong.workshop.repository.AppointmentRepository;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.MaintenancePackageRepository;
import com.mekong.workshop.repository.ReceptionIntakePhotoRepository;
import com.mekong.workshop.repository.ReceptionRepository;
import com.mekong.workshop.repository.ReceptionStatusHistoryRepository;
import com.mekong.workshop.repository.ServiceOperationRepository;
import com.mekong.workshop.repository.ServiceRequestItemRepository;
import com.mekong.workshop.util.VehicleModelCodes;
import com.mekong.workshop.util.WorkshopPersonnelIdentity;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class ReceptionService {
    private static final ZoneId VIETNAM_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final List<String> OPEN_STATUSES = List.of("CHECKING", "WAITING");
    private static final List<String> APPOINTMENT_LOOKUP_STATUSES =
            List.of("PENDING_CONFIRMATION", "CONFIRMED", "ARRIVED");
    private static final List<String> OPEN_JOB_CARD_TERMINAL_STATUSES =
            List.of("COMPLETED", "CLOSED", "CANCELLED", "INSPECTION_COMPLETED");
    private static final Set<String> STAFF_ROLES = Set.of("SERVICE_ADVISOR", "FOREMAN_QC");
    private static final Set<String> FUEL_LEVELS =
            Set.of("FULL", "THREE_QUARTER", "HALF", "QUARTER", "EMPTY");
    private static final Set<String> ITEM_TYPES =
            Set.of("MAINTENANCE_PACKAGE", "OPERATION", "REPAIR", "DIAGNOSTIC", "PARTS", "OUT_OF_SCOPE");
    private static final Set<String> APPROVAL_STATUSES = Set.of("ACCEPTED", "REJECTED");
    private static final Set<String> DIAGNOSIS_STATUSES = Set.of("NOT_STARTED", "IN_PROGRESS", "COMPLETED");
    private static final DateTimeFormatter RECEPTION_CODE_DATE = DateTimeFormatter.ofPattern("yyyyMMdd");

    private final AppointmentRepository appointmentRepository;
    private final AppointmentHistoryRepository appointmentHistoryRepository;
    private final AppointmentItemRepository appointmentItemRepository;
    private final CustomerVehicleRepository customerVehicleRepository;
    private final ReceptionRepository receptionRepository;
    private final ReceptionStatusHistoryRepository historyRepository;
    private final ServiceRequestItemRepository itemRepository;
    private final ReceptionIntakePhotoRepository photoRepository;
    private final MaintenancePackageRepository packageRepository;
    private final ServiceOperationRepository operationRepository;
    private final ResourceAvailabilityService resourceAvailabilityService;
    private final ObjectMapper objectMapper;
    private JobCardRepository jobCardRepository;
    private InspectionCatalogService inspectionCatalogService;
    private WarrantyPolicySummaryService warrantyPolicySummaryService;

    public ReceptionService(AppointmentRepository appointmentRepository,
                            AppointmentHistoryRepository appointmentHistoryRepository,
                            AppointmentItemRepository appointmentItemRepository,
                            CustomerVehicleRepository customerVehicleRepository,
                            ReceptionRepository receptionRepository,
                            ReceptionStatusHistoryRepository historyRepository,
                            ServiceRequestItemRepository itemRepository,
                            ReceptionIntakePhotoRepository photoRepository,
                            MaintenancePackageRepository packageRepository,
                            ServiceOperationRepository operationRepository,
                            ResourceAvailabilityService resourceAvailabilityService,
                            ObjectMapper objectMapper) {
        this.appointmentRepository = appointmentRepository;
        this.appointmentHistoryRepository = appointmentHistoryRepository;
        this.appointmentItemRepository = appointmentItemRepository;
        this.customerVehicleRepository = customerVehicleRepository;
        this.receptionRepository = receptionRepository;
        this.historyRepository = historyRepository;
        this.itemRepository = itemRepository;
        this.photoRepository = photoRepository;
        this.packageRepository = packageRepository;
        this.operationRepository = operationRepository;
        this.resourceAvailabilityService = resourceAvailabilityService;
        this.objectMapper = objectMapper;
    }

    @Autowired
    public void setJobCardRepository(JobCardRepository repository) {
        this.jobCardRepository = repository;
    }

    @Autowired
    public void setInspectionCatalogService(InspectionCatalogService service) {
        this.inspectionCatalogService = service;
    }

    @Autowired
    public void setWarrantyPolicySummaryService(WarrantyPolicySummaryService service) {
        this.warrantyPolicySummaryService = service;
    }

    @Transactional(readOnly = true)
    public List<ReceptionAppointmentLookupDTO> lookupAppointments(
            String appointmentCode, String phone, String licensePlate, String vin,
            Authentication authentication) {
        requireStaff(authentication);
        int suppliedFilters = countPresent(appointmentCode, phone, licensePlate, vin);
        require(suppliedFilters == 1, HttpStatus.BAD_REQUEST, "APPOINTMENT_LOOKUP_FILTER_REQUIRED",
                "Cần cung cấp chính xác một trong mã lịch, số điện thoại, biển số hoặc VIN.");

        List<Appointment> appointments;
        if (hasText(appointmentCode)) {
            appointments = appointmentRepository.findByAppointmentCodeIgnoreCase(appointmentCode.trim())
                    .filter(appointment -> APPOINTMENT_LOOKUP_STATUSES.contains(appointment.getStatus()))
                    .map(List::of)
                    .orElseGet(List::of);
        } else if (hasText(phone) || hasText(licensePlate)) {
            List<CustomerVehicle> vehicles = hasText(phone)
                    ? customerVehicleRepository.findByNormalizedCustomerPhone(normalizePhone(phone))
                    : customerVehicleRepository.findByNormalizedLicensePlate(normalizePlate(licensePlate));
            List<String> vins = vehicles.stream().map(CustomerVehicle::getVin).distinct().toList();
            appointments = vins.isEmpty() ? List.of()
                    : appointmentRepository.findByVinInAndStatusIn(vins, APPOINTMENT_LOOKUP_STATUSES);
        } else {
            appointments = appointmentRepository.findByVin(normalizeVin(vin)).stream()
                    .filter(appointment -> APPOINTMENT_LOOKUP_STATUSES.contains(appointment.getStatus()))
                    .toList();
        }

        List<String> appointmentVins = appointments.stream().map(Appointment::getVin).distinct().toList();
        Map<String, CustomerVehicle> vehiclesByVin = appointmentVins.isEmpty() ? Map.of()
                : customerVehicleRepository.findByVinIn(appointmentVins).stream()
                        .collect(Collectors.toMap(CustomerVehicle::getVin, Function.identity()));
        return appointments.stream()
                .sorted(Comparator.comparing(Appointment::getAppointmentDate))
                .map(appointment -> {
                    CustomerVehicle vehicle = vehiclesByVin.get(appointment.getVin());
                    return new ReceptionAppointmentLookupDTO(
                            appointment.getId(), appointment.getAppointmentCode(), appointment.getVin(),
                            appointment.getLicensePlate(), appointment.getCustomerId(),
                            vehicle == null ? null : vehicle.getCustomerName(),
                            vehicle == null ? null : vehicle.getCustomerPhone(),
                            appointment.getAppointmentDate(), appointment.getStatus());
                })
                .toList();
    }

    @Transactional(readOnly = true)
    public List<ReceptionAppointmentLookupDTO> lookupAppointments(
            String appointmentCode, String phone, String licensePlate, Authentication authentication) {
        return lookupAppointments(appointmentCode, phone, licensePlate, null, authentication);
    }

    @Transactional(readOnly = true)
    public ReceptionListResponseDTO list(String status, LocalDate date, String vin,
                                         int page, int size, Authentication authentication) {
        requireStaff(authentication);
        require(page >= 0 && size >= 1 && size <= 100, HttpStatus.BAD_REQUEST,
                "INVALID_PAGE_REQUEST", "page phải từ 0 và size phải từ 1 đến 100.");

        List<String> statuses = parseStatuses(status);
        String normalizedVin = hasText(vin) ? normalizeVin(vin) : null;
        Specification<Reception> specification = (root, query, criteriaBuilder) -> {
            List<jakarta.persistence.criteria.Predicate> predicates = new ArrayList<>();
            if (!statuses.isEmpty()) {
                predicates.add(root.get("status").in(statuses));
            }
            if (normalizedVin != null) {
                predicates.add(criteriaBuilder.equal(root.get("vin"), normalizedVin));
            }
            if (date != null) {
                predicates.add(criteriaBuilder.greaterThanOrEqualTo(
                        root.get("createdAt"), date.atStartOfDay()));
                predicates.add(criteriaBuilder.lessThan(
                        root.get("createdAt"), date.plusDays(1).atStartOfDay()));
            }
            return criteriaBuilder.and(predicates.toArray(jakarta.persistence.criteria.Predicate[]::new));
        };
        Page<Reception> receptions = receptionRepository.findAll(specification,
                PageRequest.of(page == 0 ? 0 : page - 1, size,
                        Sort.by(Sort.Direction.DESC, "createdAt")));
        List<Reception> pageContent = receptions.getContent();
        if (pageContent.isEmpty()) {
            return new ReceptionListResponseDTO(List.of(), receptions.getTotalElements(),
                    new ReceptionListResponseDTO.Meta(receptions.getTotalElements()));
        }

        List<UUID> receptionIds = pageContent.stream().map(Reception::getId).toList();
        List<String> vins = pageContent.stream().map(Reception::getVin).distinct().toList();
        Map<String, CustomerVehicle> vehiclesByVin = customerVehicleRepository.findByVinIn(vins).stream()
                .collect(Collectors.toMap(CustomerVehicle::getVin, Function.identity()));
        Map<UUID, Long> itemCounts = new HashMap<>();
        for (Object[] count : itemRepository.countItemsByReceptionIds(receptionIds)) {
            itemCounts.put((UUID) count[0], ((Number) count[1]).longValue());
        }
        Map<UUID, LocalDateTime> checkingStartedAt = new HashMap<>();
        for (ReceptionStatusHistory history :
                historyRepository.findByReceptionIdInAndEventTypeOrderByChangedAtDesc(
                        receptionIds, "CHECKING_STARTED")) {
            checkingStartedAt.putIfAbsent(history.getReceptionId(), history.getChangedAt());
        }
        List<ReceptionListItemDTO> data = pageContent.stream().map(reception -> {
            CustomerVehicle vehicle = vehiclesByVin.get(reception.getVin());
            LocalDateTime checkingTime = checkingStartedAt.get(reception.getId());
            if (checkingTime == null && "CHECKING".equals(reception.getStatus())) {
                checkingTime = reception.getCreatedAt();
            }
            return new ReceptionListItemDTO(
                    reception.getId(), reception.getReceptionCode(), reception.getReceptionType(),
                    reception.getStatus(), reception.getVin(),
                    vehicle == null ? null : vehicle.getLicensePlate(),
                    vehicle == null ? null : vehicle.getCustomerName(),
                    vehicle == null ? null : vehicle.getCustomerPhone(),
                    reception.getAppointmentId(), itemCounts.getOrDefault(reception.getId(), 0L),
                    toOffsetDateTime(reception.getCreatedAt()), toOffsetDateTime(checkingTime),
                    toOffsetDateTime(reception.getReceivedAt()));
        }).toList();
        return new ReceptionListResponseDTO(data, receptions.getTotalElements(),
                new ReceptionListResponseDTO.Meta(receptions.getTotalElements()));
    }

    @Transactional
    public ReceptionResponseDTO checkIn(ReceptionCheckInRequest request, Authentication authentication) {
        String role = requireStaff(authentication);
        require(request != null && request.appointmentId() != null, HttpStatus.BAD_REQUEST,
                "APPOINTMENT_ID_REQUIRED", "Mã lịch hẹn là bắt buộc.");

        Appointment appointment = appointmentRepository.findByIdForUpdate(request.appointmentId())
                .orElseThrow(() -> business(HttpStatus.NOT_FOUND, "APPOINTMENT_NOT_FOUND",
                        "Không tìm thấy lịch hẹn."));
        Reception cancelledReception = receptionRepository
                .findFirstByAppointmentIdAndStatusOrderByCreatedAtDesc(appointment.getId(), "CANCELLED")
                .orElse(null);
        Reception existing = receptionRepository
                .findFirstByAppointmentIdAndStatusNotOrderByCreatedAtDesc(appointment.getId(), "CANCELLED")
                .orElse(null);
        if (existing != null) {
            return toResponse(existing);
        }
        require(APPOINTMENT_LOOKUP_STATUSES.contains(appointment.getStatus()), HttpStatus.UNPROCESSABLE_ENTITY,
                "APPOINTMENT_NOT_CHECK_IN_ELIGIBLE", "Lịch hẹn đã hủy hoặc không thể tiếp nhận.");

        CustomerVehicle vehicle = customerVehicleRepository.findByVinForUpdate(appointment.getVin())
                .orElseThrow(() -> business(HttpStatus.NOT_FOUND, "VEHICLE_NOT_FOUND",
                        "Không tìm thấy hồ sơ xe của lịch hẹn."));
        require(appointment.getCustomerId().equals(vehicle.getCustomerId()), HttpStatus.CONFLICT,
                "APPOINTMENT_VEHICLE_OWNER_MISMATCH", "Chủ xe của lịch hẹn không khớp hồ sơ xe.");
        requireNoOpenReception(vehicle.getVin());

        String checkInNote = trimToNull(request.note());
        if ("PENDING_CONFIRMATION".equals(appointment.getStatus())) {
            require(checkInNote != null, HttpStatus.BAD_REQUEST, "UNCONFIRMED_ARRIVAL_NOTE_REQUIRED",
                    "Cần ghi chú khi tiếp nhận xe đến trước khi lịch được xác nhận.");
        }
        String receptionNote = combineAppointmentAndCheckInNotes(
                appointment.getNote(), checkInNote);

        String previousStatus = appointment.getStatus();
        if (!"ARRIVED".equals(previousStatus)) {
            LocalDateTime now = now();
            appointment.setStatus("ARRIVED");
            appointment.setCheckedInAt(now);
            appointmentRepository.save(appointment);
            AppointmentHistory history = new AppointmentHistory();
            history.setAppointmentId(appointment.getId());
            history.setEventType("PENDING_CONFIRMATION".equals(previousStatus)
                    ? "ARRIVED_UNCONFIRMED" : "ARRIVED");
            history.setPreviousStatus(previousStatus);
            history.setNewStatus("ARRIVED");
            history.setPreviousScheduledTime(appointment.getAppointmentDate());
            history.setNewScheduledTime(appointment.getAppointmentDate());
            history.setActorIdentifier(authentication.getName());
            history.setActorRole(role);
            history.setReason(checkInNote);
            history.setChangedAt(now);
            appointmentHistoryRepository.save(history);
        } else if (appointment.getCheckedInAt() == null) {
            appointment.setCheckedInAt(now());
            appointmentRepository.save(appointment);
        }

        Reception reception = newReception("APPOINTMENT", appointment.getId(), vehicle.getVin(),
                appointment.getCustomerId(), receptionNote, authentication);
        String inspectionCode = request.inspectionPackageCode() == null
                ? appointment.getInspectionPackageCode() : request.inspectionPackageCode();
        List<String> inspectionSystems = request.systemCodes() == null
                ? readJsonList(appointment.getInspectionSystemCodes()) : request.systemCodes();
        applyInspectionSelection(reception, inspectionCode, inspectionSystems);
        reception = receptionRepository.saveAndFlush(reception);
        String creationReason = cancelledReception == null
                ? checkInNote
                : "Tạo phiếu mới sau khi phiếu " + cancelledReception.getReceptionCode() + " đã bị hủy. "
                        + (checkInNote == null ? "" : checkInNote);
        recordHistory(reception, cancelledReception == null ? "CREATED" : "REOPENED",
                null, reception.getStatus(), authentication, creationReason);
        List<AppointmentItem> appointmentItems =
                appointmentItemRepository.findByAppointmentIdOrderById(appointment.getId());
        for (AppointmentItem appointmentItem : appointmentItems) {
            ServiceRequestItem item = new ServiceRequestItem();
            item.setReceptionId(reception.getId());
            item.setItemType(appointmentItem.getItemType());
            item.setItemCode(appointmentItem.getItemCode());
            item.setNameSnapshot(appointmentItem.getNameSnapshot());
            boolean preapprovedPackageItem = "MAINTENANCE_PACKAGE".equals(appointmentItem.getItemType())
                    || "INSPECTION_FEE".equalsIgnoreCase(appointmentItem.getItemCode());
            item.setApprovalOrigin(preapprovedPackageItem ? "IN_PACKAGE" : "RECEPTION_ADDON");
            item.setApprovalStatus(preapprovedPackageItem ? "NOT_REQUIRED" : "PENDING_APPROVAL");
            item.setRepairAuthorized(false);
            if (preapprovedPackageItem) {
                item.setApprovedBy(appointment.getCustomerId().toString());
                item.setApprovedAt(now());
                item.setApprovalReason("Khách đã xác nhận phạm vi khi đặt lịch.");
            }
            itemRepository.save(item);
        }
        if (appointmentItems.isEmpty() && isInspectionRequest(appointment.getNote())) {
            itemRepository.save(createInspectionDiagnosticItem(reception));
        }
        itemRepository.flush();
        return toResponse(reception);
    }

    private String combineAppointmentAndCheckInNotes(String appointmentNote, String checkInNote) {
        String bookingNote = trimToNull(appointmentNote);
        if (bookingNote == null) {
            return checkInNote;
        }
        if (checkInNote == null || checkInNote.contains(bookingNote)) {
            return checkInNote == null ? bookingNote : checkInNote;
        }
        return "Yêu cầu đặt lịch: " + bookingNote + "\nGhi chú tiếp nhận: " + checkInNote;
    }

    @Transactional
    public ReceptionResponseDTO createWalkIn(ReceptionWalkInRequest request, Authentication authentication) {
        requireStaff(authentication);
        require(request != null && request.customerId() != null, HttpStatus.BAD_REQUEST,
                "CUSTOMER_ID_REQUIRED", "Cần chọn khách hàng đã có tài khoản.");
        String vin = normalizeVin(request.vin());
        String licensePlate = normalizePlate(request.licensePlate());
        CustomerVehicle vehicle = customerVehicleRepository.findByVinForUpdate(vin).orElse(null);
        boolean vehicleProfileUpdated = vehicle == null;
        if (vehicle == null) {
            vehicle = createVehicle(request, vin, licensePlate);
        } else {
            require(request.customerId().equals(vehicle.getCustomerId()), HttpStatus.FORBIDDEN,
                    "VEHICLE_OWNER_MISMATCH", "Không thể tiếp nhận xe thuộc một khách hàng khác.");
            ensureLicensePlateAvailable(licensePlate, vin);
            if (!licensePlate.equals(normalizePlate(vehicle.getLicensePlate()))) {
                vehicle.setLicensePlate(licensePlate);
                vehicleProfileUpdated = true;
            }
            if (hasText(request.customerName())
                    && !request.customerName().trim().equals(vehicle.getCustomerName())) {
                vehicle.setCustomerName(request.customerName().trim());
                vehicleProfileUpdated = true;
            }
            if (hasText(request.customerPhone())
                    && !request.customerPhone().trim().equals(vehicle.getCustomerPhone())) {
                vehicle.setCustomerPhone(request.customerPhone().trim());
                vehicleProfileUpdated = true;
            }
            if (vehicleProfileUpdated) {
                customerVehicleRepository.save(vehicle);
            }
        }
        requireNoOpenReception(vin);

        Reception reception = newReception(
                "WALK_IN", null, vin, request.customerId(), request.note(), authentication);
        applyInspectionSelection(reception, request.inspectionPackageCode(), request.systemCodes());
        if (vehicleProfileUpdated) {
            reception.setVehicleUpdatedAt(now());
            reception.setVehicleUpdatedBy(authentication.getName());
        }
        reception = receptionRepository.saveAndFlush(reception);
        recordHistory(reception, "CREATED", null, reception.getStatus(), authentication, request.note());
        if (request.items() != null) {
            List<ServiceRequestItem> createdItems = new ArrayList<>();
            for (ReceptionItemCreateRequest itemRequest : request.items()) {
                ServiceRequestItem candidate = createItem(reception, vehicle, itemRequest, authentication);
                if (findDuplicateActiveItem(createdItems, candidate) == null) {
                    createdItems.add(itemRepository.save(candidate));
                }
            }
            itemRepository.flush();
        }
        return toResponse(reception);
    }

    @Transactional(readOnly = true)
    public ReceptionResponseDTO get(UUID receptionId, Authentication authentication) {
        String role = actorRole(authentication);
        Reception reception = findReception(receptionId);
        enforceOwnerIfCustomer(reception, role, authentication);
        return toResponse(reception);
    }

    @Transactional(readOnly = true)
    public List<ReceptionHistoryDTO> getHistory(UUID receptionId, Authentication authentication) {
        String role = actorRole(authentication);
        Reception reception = findReception(receptionId);
        enforceOwnerIfCustomer(reception, role, authentication);
        return historyRepository.findByReceptionIdOrderByChangedAtAscIdAsc(receptionId).stream()
                .map(ReceptionHistoryDTO::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<ReceptionResponseDTO> getMine(Authentication authentication) {
        UUID customerId = WorkshopCustomerIdentity.customerId(authentication);
        require(customerId != null, HttpStatus.FORBIDDEN, "CUSTOMER_ID_REQUIRED",
                "Tài khoản khách hàng chưa được liên kết với chủ xe.");
        return receptionRepository.findByCustomerIdOrderByCreatedAtDesc(customerId).stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional
    public ReceptionResponseDTO addItem(
            UUID receptionId, ReceptionItemCreateRequest request, Authentication authentication) {
        requireStaff(authentication);
        Reception reception = findReceptionForUpdate(receptionId);
        requireMutable(reception);
        CustomerVehicle vehicle = customerVehicleRepository.findById(reception.getVin())
                .orElseThrow(() -> business(HttpStatus.NOT_FOUND, "VEHICLE_NOT_FOUND",
                        "Không tìm thấy hồ sơ xe."));
        ServiceRequestItem candidate = createItem(reception, vehicle, request, authentication);
        List<ServiceRequestItem> existingItems =
                itemRepository.findByReceptionIdOrderByCreatedAtAscIdAsc(receptionId);
        if (findDuplicateActiveItem(existingItems, candidate) != null) {
            return toResponse(reception);
        }
        itemRepository.save(candidate);
        itemRepository.flush();
        return toResponse(reception);
    }

    @Transactional
    public ReceptionResponseDTO updateDiagnosis(
            UUID receptionId, UUID itemId, ReceptionDiagnosisRequest request, Authentication authentication) {
        requireStaff(authentication);
        Reception reception = findReceptionForUpdate(receptionId);
        require(reception.getStatus().equals("CHECKING") || reception.getStatus().equals("RECEIVED"),
                HttpStatus.CONFLICT, "RECEPTION_DIAGNOSIS_NOT_ALLOWED",
                "Chỉ có thể cập nhật chẩn đoán khi Reception đang kiểm tra hoặc đã nhận xe.");
        require(request != null && request.status() != null, HttpStatus.BAD_REQUEST,
                "DIAGNOSIS_STATUS_REQUIRED", "Trạng thái kiểm tra/chẩn đoán là bắt buộc.");
        String status = request.status().trim().toUpperCase(Locale.ROOT);
        require(DIAGNOSIS_STATUSES.contains(status), HttpStatus.BAD_REQUEST,
                "INVALID_DIAGNOSIS_STATUS", "Trạng thái kiểm tra/chẩn đoán không hợp lệ.");
        ServiceRequestItem item = findItemForUpdate(receptionId, itemId);
        item.setDiagnosisStatus(status);
        item.setDiagnosisNote(trimToNull(request.note()));
        item.setUpdatedAt(now());
        itemRepository.save(item);
        return toResponse(reception);
    }

    @Transactional
    public ReceptionResponseDTO updatePreliminaryDiagnosis(
            UUID receptionId, ReceptionPreliminaryDiagnosisRequest request, Authentication authentication) {
        requireStaff(authentication);
        Reception reception = findReceptionForUpdate(receptionId);
        require(OPEN_STATUSES.contains(reception.getStatus()), HttpStatus.CONFLICT,
                "RECEPTION_DIAGNOSIS_NOT_ALLOWED",
                "Chỉ có thể cập nhật chẩn đoán sơ bộ khi Reception đang CHECKING hoặc WAITING.");
        require(request != null, HttpStatus.BAD_REQUEST, "PRELIMINARY_DIAGNOSIS_REQUIRED",
                "Thông tin chẩn đoán sơ bộ là bắt buộc.");
        List<String> checks = request.checks() == null ? List.of() : request.checks().stream()
                .map(this::trimToNull)
                .filter(java.util.Objects::nonNull)
                .toList();
        require(checks.size() <= 20, HttpStatus.BAD_REQUEST, "PRELIMINARY_CHECKS_INVALID",
                "Không được ghi quá 20 hướng kiểm tra sơ bộ.");
        reception.setPreliminarySymptoms(trimToNull(request.symptoms()));
        reception.setPreliminaryFindings(trimToNull(request.findings()));
        reception.setPreliminaryChecks(checks.toArray(String[]::new));
        reception.setDiagnosedBy(authentication.getName());
        reception.setDiagnosedAt(now());
        reception.setUpdatedAt(now());
        receptionRepository.save(reception);
        return toResponse(reception);
    }

    @Transactional
    public ReceptionResponseDTO updateInspectionSelection(
            UUID receptionId, com.mekong.workshop.dto.InspectionSelectionRequest request,
            Authentication authentication) {
        requireStaff(authentication);
        Reception reception = findReceptionForUpdate(receptionId);
        require(OPEN_STATUSES.contains(reception.getStatus()), HttpStatus.CONFLICT,
                "RECEPTION_INSPECTION_SELECTION_LOCKED",
                "Chỉ có thể cập nhật lựa chọn kiểm tra khi Reception đang CHECKING hoặc WAITING.");
        require(request != null, HttpStatus.BAD_REQUEST, "INSPECTION_SELECTION_REQUIRED",
                "Lựa chọn gói kiểm tra là bắt buộc.");
        applyInspectionSelection(reception, request.inspectionPackageCode(), request.systemCodes());
        reception.setUpdatedAt(now());
        receptionRepository.save(reception);
        return toResponse(reception);
    }

    @Transactional
    public ReceptionResponseDTO approveItem(
            UUID receptionId, UUID itemId, ReceptionItemApprovalRequest request,
            Authentication authentication) {
        String role = actorRole(authentication);
        require("CUSTOMER".equals(role), HttpStatus.FORBIDDEN,
                "CUSTOMER_APPROVAL_REQUIRED", "Chỉ khách hàng sở hữu xe được duyệt hạng mục.");
        Reception reception = findReceptionForUpdate(receptionId);
        enforceOwnerIfCustomer(reception, role, authentication);
        require(!"CANCELLED".equals(reception.getStatus()), HttpStatus.CONFLICT,
                "RECEPTION_CLOSED", "Reception đã hủy, không thể duyệt hạng mục.");
        require(request != null && request.status() != null, HttpStatus.BAD_REQUEST,
                "ITEM_APPROVAL_STATUS_REQUIRED", "Trạng thái duyệt là bắt buộc.");
        String targetStatus = request.status().trim().toUpperCase(Locale.ROOT);
        require(APPROVAL_STATUSES.contains(targetStatus), HttpStatus.BAD_REQUEST,
                "INVALID_ITEM_APPROVAL_STATUS", "Khách hàng chỉ có thể ACCEPT hoặc REJECT hạng mục.");
        ServiceRequestItem item = findItemForUpdate(receptionId, itemId);
        require("PENDING_APPROVAL".equals(item.getApprovalStatus()), HttpStatus.CONFLICT,
                "ITEM_ALREADY_DECIDED", "Hạng mục đã được duyệt hoặc hủy.");
        String reason = trimToNull(request.reason());
        if ("REJECTED".equals(targetStatus)) {
            require(reason != null, HttpStatus.BAD_REQUEST, "REJECTION_REASON_REQUIRED",
                    "Cần ghi lý do từ chối hạng mục.");
        }
        item.setApprovalStatus(targetStatus);
        item.setRepairAuthorized("ACCEPTED".equals(targetStatus));
        item.setApprovalReason(reason);
        item.setApprovedBy(authentication.getName());
        item.setApprovedAt(now());
        item.setUpdatedAt(now());
        itemRepository.save(item);
        return toResponse(reception);
    }

    @Transactional
    public ReceptionResponseDTO cancelItem(
            UUID receptionId, UUID itemId, ReceptionCancelRequest request, Authentication authentication) {
        requireStaff(authentication);
        Reception reception = findReceptionForUpdate(receptionId);
        requireMutable(reception);
        String reason = requiredText(request == null ? null : request.reason(),
                "ITEM_CANCEL_REASON_REQUIRED", "Cần ghi lý do hủy hạng mục.");
        ServiceRequestItem item = findItemForUpdate(receptionId, itemId);
        require(!"CANCELLED".equals(item.getApprovalStatus()), HttpStatus.CONFLICT,
                "ITEM_ALREADY_CANCELLED", "Hạng mục đã được hủy.");
        item.setApprovalStatus("CANCELLED");
        item.setRepairAuthorized(false);
        item.setApprovalReason(reason);
        item.setApprovedBy(authentication.getName());
        item.setApprovedAt(now());
        item.setUpdatedAt(now());
        itemRepository.save(item);
        return toResponse(reception);
    }

    @Transactional
    public ReceptionResponseDTO updateVehicle(
            UUID receptionId, ReceptionVehicleUpdateRequest request, Authentication authentication) {
        requireStaff(authentication);
        Reception reception = findReceptionForUpdate(receptionId);
        requireMutable(reception);
        require(request != null, HttpStatus.BAD_REQUEST, "VEHICLE_UPDATE_REQUIRED",
                "Thông tin cập nhật xe là bắt buộc.");
        CustomerVehicle vehicle = customerVehicleRepository.findByVinForUpdate(reception.getVin())
                .orElseThrow(() -> business(HttpStatus.NOT_FOUND, "VEHICLE_NOT_FOUND",
                        "Không tìm thấy hồ sơ xe."));
        String plate = normalizePlate(request.licensePlate());
        ensureLicensePlateAvailable(plate, vehicle.getVin());
        vehicle.setLicensePlate(plate);
        if (request.customerName() != null) {
            vehicle.setCustomerName(trimToNull(request.customerName()));
        }
        if (request.customerPhone() != null) {
            vehicle.setCustomerPhone(trimToNull(request.customerPhone()));
        }
        if (hasText(request.brand())) {
            vehicle.setBrand(request.brand().trim());
        }
        if (hasText(request.model())) {
            vehicle.setModel(request.model().trim());
        }
        if (request.variant() != null) {
            vehicle.setVariant(trimToNull(request.variant()));
        }
        if (request.color() != null) {
            vehicle.setColor(trimToNull(request.color()));
        }
        if (request.modelCode() != null) {
            String modelCode = normalizeModel(request.modelCode());
            require(VehicleModelCodes.SUPPORTED.contains(modelCode), HttpStatus.UNPROCESSABLE_ENTITY,
                    "UNSUPPORTED_VEHICLE_MODEL", "Model xe phải thuộc danh mục chuẩn Workshop.");
            vehicle.setModelCode(modelCode);
        }
        if (request.productionYear() != null) {
            require(request.productionYear() >= 1900, HttpStatus.BAD_REQUEST,
                    "INVALID_PRODUCTION_YEAR", "Năm sản xuất không hợp lệ.");
            vehicle.setProductionYear(request.productionYear());
        }
        if (request.currentMileage() != null) {
            require(request.currentMileage() >= 0, HttpStatus.BAD_REQUEST,
                    "INVALID_VEHICLE_MILEAGE", "Số km hiện tại phải là số không âm.");
            vehicle.setCurrentMileage(request.currentMileage());
        }
        customerVehicleRepository.save(vehicle);
        reception.setVehicleUpdatedAt(now());
        reception.setVehicleUpdatedBy(authentication.getName());
        reception.setUpdatedAt(now());
        receptionRepository.save(reception);
        return toResponse(reception);
    }

    @Transactional
    public ReceptionResponseDTO startChecking(UUID receptionId, Authentication authentication) {
        requireStaff(authentication);
        Reception reception = findReceptionForUpdate(receptionId);
        require("WAITING".equals(reception.getStatus()), HttpStatus.CONFLICT,
                "RECEPTION_NOT_WAITING", "Reception không ở trạng thái WAITING.");
        require(hasAvailableBay(), HttpStatus.CONFLICT, "WORKSHOP_AT_CAPACITY",
                "Xưởng vẫn đang hết công suất; Reception tiếp tục ở WAITING.");
        String previousStatus = reception.getStatus();
        reception.setStatus("CHECKING");
        reception.setUpdatedAt(now());
        reception = receptionRepository.save(reception);
        recordHistory(reception, "CHECKING_STARTED", previousStatus,
                reception.getStatus(), authentication, null);
        return toResponse(reception);
    }

    @Transactional
    public ReceptionResponseDTO returnToWaiting(UUID receptionId, Authentication authentication) {
        requireStaff(authentication);
        Reception reception = findReceptionForUpdate(receptionId);
        require("CHECKING".equals(reception.getStatus()), HttpStatus.CONFLICT,
                "RECEPTION_NOT_CHECKING", "Chỉ Reception đang CHECKING mới có thể chuyển về WAITING.");
        String previousStatus = reception.getStatus();
        reception.setStatus("WAITING");
        reception.setUpdatedAt(now());
        reception = receptionRepository.saveAndFlush(reception);
        recordHistory(reception, "RETURNED_TO_WAITING", previousStatus,
                reception.getStatus(), authentication, null);
        return toResponse(reception);
    }

    @Transactional
    public ReceptionResponseDTO receive(
            UUID receptionId, ReceptionReceiveRequest request, Authentication authentication) {
        requireStaff(authentication);
        Reception reception = findReceptionForUpdate(receptionId);
        require("CHECKING".equals(reception.getStatus()), HttpStatus.CONFLICT,
                "RECEPTION_INVALID_STATE", "Chỉ Reception đang CHECKING mới được chốt RECEIVED.");
        require(request != null, HttpStatus.BAD_REQUEST, "RECEPTION_HANDOVER_REQUIRED",
                "Thông tin bàn giao xe là bắt buộc.");
        require(hasText(request.handedOverBy()), HttpStatus.BAD_REQUEST,
                "HANDED_OVER_BY_REQUIRED", "Tên người thực tế bàn giao xe là bắt buộc.");
        require(request.odometerAtReception() != null && request.odometerAtReception() >= 0,
                HttpStatus.BAD_REQUEST, "INVALID_RECEPTION_ODOMETER",
                "Số km tiếp nhận phải là số không âm.");
        CustomerVehicle vehicle = customerVehicleRepository.findByVinForUpdate(reception.getVin())
                .orElse(null);
        Appointment linkedAppointment = reception.getAppointmentId() == null ? null
                : appointmentRepository.findById(reception.getAppointmentId()).orElse(null);
        validateMinimumReceptionOdometer(request.odometerAtReception(), vehicle, linkedAppointment);
        require(Boolean.TRUE.equals(request.customerAcknowledged()), HttpStatus.CONFLICT,
                "CUSTOMER_ACKNOWLEDGEMENT_REQUIRED",
                "Cần xác nhận khách đã đồng ý/ký nhận; nếu khách không ký, hãy hủy Reception kèm lý do.");
        String fuelLevel = request.fuelLevel() == null ? "" : request.fuelLevel().trim().toUpperCase(Locale.ROOT);
        require(FUEL_LEVELS.contains(fuelLevel), HttpStatus.BAD_REQUEST,
                "INVALID_FUEL_LEVEL", "Mức nhiên liệu không hợp lệ.");
        require(!request.safetyWarningFlag() || hasText(request.safetyNote()), HttpStatus.BAD_REQUEST,
                "SAFETY_NOTE_REQUIRED", "Cần ghi chú đánh giá khi bật cảnh báo an toàn.");
        require(request.exteriorChecklist() != null, HttpStatus.BAD_REQUEST,
                "EXTERIOR_CHECKLIST_REQUIRED", "Checklist ngoại thất là bắt buộc.");
        List<String> checklist = request.exteriorChecklist().stream()
                .map(this::trimToNull).filter(java.util.Objects::nonNull).distinct().toList();
        require(!checklist.isEmpty(), HttpStatus.BAD_REQUEST,
                "EXTERIOR_CHECKLIST_REQUIRED", "Cần ghi ít nhất một mục trong checklist ngoại thất.");
        require(itemRepository.findByReceptionIdOrderByCreatedAtAscIdAsc(receptionId).stream()
                        .anyMatch(item -> !"CANCELLED".equals(item.getApprovalStatus())),
                HttpStatus.UNPROCESSABLE_ENTITY, "RECEPTION_ITEM_REQUIRED",
                "Cần có ít nhất một hạng mục dịch vụ chưa bị hủy trước khi chốt RECEIVED.");

        reception.setHandedOverBy(request.handedOverBy().trim());
        reception.setOdometerAtReception(request.odometerAtReception());
        reception.setFuelLevel(fuelLevel);
        reception.setExteriorChecklist(writeJson(checklist));
        reception.setInteriorNote(trimToNull(request.interiorNote()));
        reception.setAdditionalDamageNote(trimToNull(request.additionalDamageNote()));
        reception.setSafetyWarningFlag(request.safetyWarningFlag());
        reception.setSafetyNote(trimToNull(request.safetyNote()));
        reception.setCustomerAcknowledged(true);
        reception.setCustomerAcknowledgedBy(authentication.getName());
        reception.setCustomerAcknowledgedAt(now());
        reception.setReceivedAt(now());
        reception.setReceivedBy(authentication.getName());
        String previousStatus = reception.getStatus();
        reception.setStatus("RECEIVED");
        reception.setUpdatedAt(now());
        reception = receptionRepository.saveAndFlush(reception);
        if (vehicle != null && (vehicle.getCurrentMileage() == null
                || request.odometerAtReception() > vehicle.getCurrentMileage())) {
            vehicle.setCurrentMileage(request.odometerAtReception());
            customerVehicleRepository.save(vehicle);
        }
        recordHistory(reception, "RECEIVED", previousStatus, reception.getStatus(),
                authentication, "Khách đã ký xác nhận bàn giao");
        return toResponse(reception);
    }

    @Transactional
    public ReceptionResponseDTO cancel(
            UUID receptionId, ReceptionCancelRequest request, Authentication authentication) {
        requireStaff(authentication);
        Reception reception = findReceptionForUpdate(receptionId);
        require(OPEN_STATUSES.contains(reception.getStatus()), HttpStatus.CONFLICT,
                "RECEPTION_NOT_OPEN", "Chỉ Reception đang mở mới được hủy.");
        String reason = requiredText(request == null ? null : request.reason(),
                "CANCEL_REASON_REQUIRED", "Cần ghi lý do hủy/từ chối tiếp nhận.");
        LocalDateTime now = now();
        String previousStatus = reception.getStatus();
        reception.setStatus("CANCELLED");
        reception.setCancelledAt(now);
        reception.setCancelledBy(authentication.getName());
        reception.setCancellationReason(reason);
        reception.setUpdatedAt(now);
        for (ServiceRequestItem item : itemRepository.findByReceptionIdOrderByCreatedAtAscIdAsc(receptionId)) {
            if (!"CANCELLED".equals(item.getApprovalStatus())) {
                item.setApprovalStatus("CANCELLED");
                item.setRepairAuthorized(false);
                item.setApprovalReason(reason);
                item.setApprovedBy(authentication.getName());
                item.setApprovedAt(now);
                item.setUpdatedAt(now);
                itemRepository.save(item);
            }
        }
        reception = receptionRepository.saveAndFlush(reception);
        recordHistory(reception, "CANCELLED", previousStatus, reception.getStatus(),
                authentication, reason);
        return toResponse(reception);
    }

    Reception findReceptionForPhotoUpdate(UUID receptionId) {
        Reception reception = findReceptionForUpdate(receptionId);
        requireMutable(reception);
        return reception;
    }

    ReceptionResponseDTO toResponse(Reception reception) {
        List<ReceptionItemDTO> items = itemRepository.findByReceptionIdOrderByCreatedAtAscIdAsc(reception.getId())
                .stream().map(this::toItemDTO).toList();
        List<ReceptionPhotoDTO> photos = photoRepository.findByReceptionIdOrderByCreatedAtAscIdAsc(reception.getId())
                .stream().map(this::toPhotoDTO).toList();
        return new ReceptionResponseDTO(
                reception.getId(), reception.getReceptionCode(), reception.getReceptionType(),
                reception.getAppointmentId(), reception.getVin(), reception.getCustomerId(),
                reception.getStatus(), reception.getCheckInNote(), reception.getHandedOverBy(),
                reception.isSafetyWarningFlag(), reception.getSafetyNote(), readChecklist(reception),
                reception.getInteriorNote(), reception.getOdometerAtReception(), reception.getFuelLevel(),
                reception.getAdditionalDamageNote(), reception.isCustomerAcknowledged(),
                reception.getCustomerAcknowledgedBy(), reception.getCustomerAcknowledgedAt(),
                reception.getReceivedAt(), reception.getReceivedBy(), reception.getCancelledAt(),
                reception.getCancelledBy(), reception.getCancellationReason(), reception.getCreatedBy(),
                reception.getCreatedAt(), reception.getUpdatedAt(), items, photos,
                reception.getPreliminarySymptoms(), reception.getPreliminaryFindings(),
                reception.getPreliminaryChecks() == null ? List.of() : List.of(reception.getPreliminaryChecks()),
                reception.getDiagnosedBy(), reception.getDiagnosedAt(),
                reception.getInspectionPackageCode(), readJsonList(reception.getInspectionSystemCodes()),
                warrantyPolicySummaryService == null ? null
                        : warrantyPolicySummaryService.forVin(reception.getVin()));
    }

    private CustomerVehicle createVehicle(
            ReceptionWalkInRequest request, String vin, String licensePlate) {
        require(request.customerId() != null, HttpStatus.BAD_REQUEST, "CUSTOMER_ID_REQUIRED",
                "Cần chọn khách hàng đã có tài khoản.");
        require(customerVehicleRepository.existsByCustomerId(request.customerId()),
                HttpStatus.UNPROCESSABLE_ENTITY, "CUSTOMER_NOT_FOUND",
                "Không tìm thấy khách hàng hiện có trong hồ sơ Workshop.");
        String modelCode = normalizeModel(request.modelCode());
        require(modelCode != null && VehicleModelCodes.SUPPORTED.contains(modelCode), HttpStatus.UNPROCESSABLE_ENTITY,
                "UNSUPPORTED_VEHICLE_MODEL", "Xe mới phải thuộc danh mục 8 model chuẩn của Workshop.");
        require(hasText(request.brand()) && hasText(request.model())
                        && request.productionYear() != null && request.currentMileage() != null
                        && request.currentMileage() >= 0,
                HttpStatus.BAD_REQUEST, "VEHICLE_PROFILE_REQUIRED",
                "Xe mới cần có hãng, dòng xe, năm sản xuất và số km hợp lệ.");
        require(request.productionYear() >= 1900, HttpStatus.BAD_REQUEST,
                "INVALID_PRODUCTION_YEAR", "Năm sản xuất không hợp lệ.");
        ensureLicensePlateAvailable(licensePlate, vin);
        CustomerVehicle vehicle = new CustomerVehicle();
        vehicle.setVin(vin);
        vehicle.setLicensePlate(licensePlate);
        vehicle.setCustomerId(request.customerId());
        vehicle.setCustomerName(trimToNull(request.customerName()));
        vehicle.setCustomerPhone(trimToNull(request.customerPhone()));
        vehicle.setBrand(request.brand().trim());
        vehicle.setModel(request.model().trim());
        vehicle.setModelCode(modelCode);
        vehicle.setProductionYear(request.productionYear());
        vehicle.setCurrentMileage(request.currentMileage());
        return customerVehicleRepository.saveAndFlush(vehicle);
    }

    private Reception newReception(
            String type, UUID appointmentId, String vin, UUID customerId, String note,
            Authentication authentication) {
        Reception reception = new Reception();
        reception.setReceptionCode("REC-" + LocalDateTime.now(VIETNAM_ZONE).format(RECEPTION_CODE_DATE)
                + "-" + String.format(Locale.ROOT, "%08d", receptionRepository.nextReceptionCodeSequence()));
        reception.setReceptionType(type);
        reception.setAppointmentId(appointmentId);
        reception.setVin(vin);
        reception.setCustomerId(customerId);
        reception.setStatus(hasAvailableBay() ? "CHECKING" : "WAITING");
        reception.setCheckInNote(trimToNull(note));
        reception.setCreatedBy(WorkshopPersonnelIdentity.loginIdentity(authentication));
        reception.setCreatedAt(now());
        reception.setUpdatedAt(now());
        return reception;
    }

    private ServiceRequestItem createItem(
            Reception reception,
            CustomerVehicle vehicle,
            ReceptionItemCreateRequest request,
            Authentication authentication) {
        require(request != null && request.itemType() != null, HttpStatus.BAD_REQUEST,
                "ITEM_TYPE_REQUIRED", "Loại hạng mục là bắt buộc.");
        String type = request.itemType().trim().toUpperCase(Locale.ROOT);
        require(ITEM_TYPES.contains(type), HttpStatus.BAD_REQUEST,
                "INVALID_ITEM_TYPE", "Loại hạng mục không hợp lệ.");
        ServiceRequestItem item = new ServiceRequestItem();
        item.setReceptionId(reception.getId());
        item.setItemType(type);
        item.setDiagnosisStatus("NOT_STARTED");
        item.setRepairAuthorized(false);
        boolean preapprovedPackageItem = "MAINTENANCE_PACKAGE".equals(type)
                || "INSPECTION_FEE".equalsIgnoreCase(request.itemCode());
        item.setApprovalOrigin(preapprovedPackageItem ? "IN_PACKAGE" : "RECEPTION_ADDON");
        if (preapprovedPackageItem) {
            item.setApprovalStatus("NOT_REQUIRED");
            item.setApprovedBy(authentication.getName());
            item.setApprovedAt(now());
            item.setApprovalReason("Phạm vi đã được khách xác nhận.");
        }

        if ("MAINTENANCE_PACKAGE".equals(type)) {
            String code = requiredText(request.itemCode(), "PACKAGE_CODE_REQUIRED",
                    "Mã gói bảo dưỡng là bắt buộc.");
            MaintenancePackage maintenancePackage = packageRepository.findByCodeIgnoreCaseAndActiveTrue(code)
                    .orElseThrow(() -> business(HttpStatus.UNPROCESSABLE_ENTITY,
                            "MAINTENANCE_PACKAGE_NOT_FOUND", "Không tìm thấy gói bảo dưỡng đang hoạt động."));
            item.setItemCode(maintenancePackage.getCode());
            item.setNameSnapshot(maintenancePackage.getName());
        } else if ("OPERATION".equals(type)) {
            String code = requiredText(request.itemCode(), "OPERATION_CODE_REQUIRED",
                    "Mã thao tác là bắt buộc.").toUpperCase(Locale.ROOT);
            ServiceOperation operation = operationRepository.findByOperationCodeAndActiveTrue(code)
                    .orElseThrow(() -> business(HttpStatus.UNPROCESSABLE_ENTITY,
                            "SERVICE_OPERATION_NOT_FOUND", "Không tìm thấy thao tác dịch vụ đang hoạt động."));
            String operationModel = normalizeModel(operation.getModel());
            String vehicleModel = normalizeModel(vehicle.getModelCode());
            require(operationModel == null || operationModel.equals(vehicleModel), HttpStatus.UNPROCESSABLE_ENTITY,
                    "OPERATION_MODEL_MISMATCH", "Thao tác không áp dụng cho model xe này.");
            item.setItemCode(operation.getOperationCode());
            item.setNameSnapshot(operation.getName());
        } else {
            String description = requiredText(request.description(), "ITEM_DESCRIPTION_REQUIRED",
                    "Cần mô tả hạng mục yêu cầu.");
            item.setItemCode(trimToNull(request.itemCode()));
            item.setDescription(description);
            String name = trimToNull(request.name());
            item.setNameSnapshot(name == null ? typeLabel(type) : name);
            if ("OUT_OF_SCOPE".equals(type)) {
                item.setApprovalStatus("REJECTED");
                item.setApprovalReason("Hạng mục ngoài phạm vi dịch vụ Workshop.");
                item.setApprovedBy(authentication.getName());
                item.setApprovedAt(now());
            }
        }
        return item;
    }

    private void validateMinimumReceptionOdometer(
            Integer odometer, CustomerVehicle vehicle, Appointment appointment) {
        Integer vehicleMileage = vehicle == null ? null : vehicle.getCurrentMileage();
        Integer appointmentMileage = appointment == null ? null : appointment.getMileageMilestone();
        Integer minOdometer = null;
        String source = null;
        if (vehicleMileage != null && vehicleMileage >= 0) {
            minOdometer = vehicleMileage;
            source = "số km hiện tại của xe (" + vehicleMileage + " km)";
        }
        if (appointmentMileage != null && appointmentMileage >= 0) {
            if (minOdometer == null || appointmentMileage > minOdometer) {
                minOdometer = appointmentMileage;
                source = "mốc km đã khai báo trên lịch hẹn (" + appointmentMileage + " km)";
            } else if (appointmentMileage.equals(minOdometer)) {
                source = "số km hiện tại của xe và lịch hẹn (" + minOdometer + " km)";
            }
        }
        if (minOdometer != null && odometer < minOdometer) {
            Map<String, Object> details = new HashMap<>();
            details.put("minOdometer", minOdometer);
            details.put("receivedOdometer", odometer);
            if (vehicleMileage != null) {
                details.put("vehicleCurrentMileage", vehicleMileage);
            }
            if (appointmentMileage != null) {
                details.put("appointmentMileageMilestone", appointmentMileage);
            }
            throw new BusinessException(HttpStatus.BAD_REQUEST, "INVALID_RECEPTION_ODOMETER",
                    "Số km tiếp nhận (" + odometer + " km) không được nhỏ hơn số km tối thiểu hợp lệ "
                            + minOdometer + " km theo " + source + ".",
                    details);
        }
    }

    private ServiceRequestItem findDuplicateActiveItem(
            List<ServiceRequestItem> existingItems, ServiceRequestItem candidate) {
        if (existingItems == null || existingItems.isEmpty() || candidate == null) {
            return null;
        }
        String candidateKey = activeItemDeduplicationKey(candidate);
        if (candidateKey == null) {
            return null;
        }
        for (ServiceRequestItem existing : existingItems) {
            if (existing == null || isInactiveRequestItem(existing)) {
                continue;
            }
            if (candidateKey.equals(activeItemDeduplicationKey(existing))) {
                return existing;
            }
        }
        return null;
    }

    private boolean isInactiveRequestItem(ServiceRequestItem item) {
        String approvalStatus = item.getApprovalStatus() == null
                ? "" : item.getApprovalStatus().trim().toUpperCase(Locale.ROOT);
        return "CANCELLED".equals(approvalStatus) || "REJECTED".equals(approvalStatus);
    }

    private String activeItemDeduplicationKey(ServiceRequestItem item) {
        String type = item.getItemType() == null ? "" : item.getItemType().trim().toUpperCase(Locale.ROOT);
        if (hasText(item.getItemCode())) {
            return type + "|CODE:" + item.getItemCode().trim().toUpperCase(Locale.ROOT);
        }
        String normalizedName = JobCardService.normalizeOperationName(item.getNameSnapshot());
        if (normalizedName == null) {
            return null;
        }
        return type + "|NAME:" + normalizedName;
    }

    private void requireNoOpenReception(String vin) {
        List<Reception> openReceptions = receptionRepository.findByVinAndStatusIn(vin, OPEN_STATUSES);
        if (!openReceptions.isEmpty()) {
            throw openReceptionExists(openReceptions.get(0), null);
        }
        if (receptionRepository.existsByVinAndStatusIn(vin, OPEN_STATUSES)) {
            throw openReceptionExists(null, null);
        }

        List<Reception> receivedReceptions = receptionRepository.findByVinAndStatusIn(vin, List.of("RECEIVED"));
        JobCard openJobCard = jobCardRepository
                .findFirstByVinAndStatusNotInOrderByCreatedAtDesc(vin, OPEN_JOB_CARD_TERMINAL_STATUSES)
                .orElse(null);
        if (openJobCard != null) {
            Reception linkedReception = receivedReceptions.stream()
                    .filter(reception -> reception.getId().equals(openJobCard.getReceptionId()))
                    .findFirst().orElse(null);
            throw openReceptionExists(linkedReception, openJobCard);
        }
        for (Reception reception : receivedReceptions) {
            if (!jobCardRepository.existsByReceptionId(reception.getId())) {
                throw openReceptionExists(reception, null);
            }
        }
    }

    private BusinessException openReceptionExists(Reception reception, JobCard jobCard) {
        Map<String, Object> details = new HashMap<>();
        details.put("receptionId", reception == null ? null : reception.getId());
        details.put("receptionNumber", reception == null ? null : reception.getReceptionCode());
        details.put("appointmentId", reception == null ? null : reception.getAppointmentId());
        details.put("status", reception == null ? null : reception.getStatus());
        if (jobCard != null) {
            details.put("jobCardId", jobCard.getId());
            details.put("jobCardNumber", jobCard.getJobCardNumber());
        }
        return new BusinessException(HttpStatus.CONFLICT, "OPEN_RECEPTION_EXISTS",
                "Xe đang có phiếu tiếp nhận hoặc Job Card chưa kết thúc.", details);
    }

    private void ensureLicensePlateAvailable(String plate, String vin) {
        boolean conflict = customerVehicleRepository.findByNormalizedLicensePlate(plate).stream()
                .anyMatch(vehicle -> !vehicle.getVin().equals(vin));
        require(!conflict, HttpStatus.CONFLICT, "LICENSE_PLATE_IN_USE",
                "Biển số đã được gắn với một hồ sơ xe khác.");
    }

    private boolean hasAvailableBay() {
        return resourceAvailabilityService.getServiceBays().stream()
                .anyMatch(bay -> "AVAILABLE".equals(bay.status()));
    }

    private Reception findReception(UUID id) {
        return receptionRepository.findById(id)
                .orElseThrow(() -> business(HttpStatus.NOT_FOUND, "RECEPTION_NOT_FOUND",
                        "Không tìm thấy phiếu tiếp nhận."));
    }

    private Reception findReceptionForUpdate(UUID id) {
        return receptionRepository.findByIdForUpdate(id)
                .orElseThrow(() -> business(HttpStatus.NOT_FOUND, "RECEPTION_NOT_FOUND",
                        "Không tìm thấy phiếu tiếp nhận."));
    }

    private ServiceRequestItem findItemForUpdate(UUID receptionId, UUID itemId) {
        return itemRepository.findByIdAndReceptionIdForUpdate(itemId, receptionId)
                .orElseThrow(() -> business(HttpStatus.NOT_FOUND, "SERVICE_REQUEST_ITEM_NOT_FOUND",
                        "Không tìm thấy hạng mục yêu cầu."));
    }

    private void requireMutable(Reception reception) {
        require(OPEN_STATUSES.contains(reception.getStatus()), HttpStatus.CONFLICT,
                "RECEPTION_NOT_OPEN", "Chỉ có thể chỉnh sửa Reception đang CHECKING hoặc WAITING.");
    }

    private void enforceOwnerIfCustomer(Reception reception, String role, Authentication authentication) {
        if ("CUSTOMER".equals(role)) {
            UUID customerId = WorkshopCustomerIdentity.customerId(authentication);
            require(reception.getCustomerId().equals(customerId), HttpStatus.FORBIDDEN,
                    "RECEPTION_FORBIDDEN", "Bạn không có quyền truy cập Reception này.");
        }
    }

    private void recordHistory(Reception reception, String eventType, String previousStatus, String newStatus,
                               Authentication authentication, String reason) {
        ReceptionStatusHistory history = new ReceptionStatusHistory();
        history.setReceptionId(reception.getId());
        history.setEventType(eventType);
        history.setPreviousStatus(previousStatus);
        history.setNewStatus(newStatus);
        history.setActorIdentifier(authentication.getName());
        history.setActorRole(actorRole(authentication));
        history.setReason(trimToNull(reason));
        history.setChangedAt(now());
        historyRepository.save(history);
    }

    private String requireStaff(Authentication authentication) {
        String role = actorRole(authentication);
        require(STAFF_ROLES.contains(role), HttpStatus.FORBIDDEN, "FORBIDDEN",
                "Chỉ Cố vấn dịch vụ hoặc Quản đốc được thao tác Reception.");
        return role;
    }

    private String actorRole(Authentication authentication) {
        require(authentication != null && authentication.isAuthenticated(), HttpStatus.UNAUTHORIZED,
                "AUTHENTICATION_REQUIRED", "Vui lòng đăng nhập để thực hiện thao tác.");
        return authentication.getAuthorities().stream()
                .map(authority -> authority.getAuthority())
                .filter(authority -> authority.startsWith("ROLE_"))
                .map(authority -> authority.substring("ROLE_".length()))
                .filter(role -> Set.of("CUSTOMER", "SERVICE_ADVISOR", "FOREMAN_QC").contains(role))
                .findFirst()
                .orElseThrow(() -> business(HttpStatus.FORBIDDEN, "FORBIDDEN",
                        "Vai trò không được phép thao tác Reception."));
    }

    private ReceptionItemDTO toItemDTO(ServiceRequestItem item) {
        return new ReceptionItemDTO(item.getId(), item.getItemType(), item.getItemCode(),
                item.getNameSnapshot(), item.getDescription(), item.getDiagnosisStatus(),
                item.getDiagnosisNote(), item.getApprovalStatus(), item.isRepairAuthorized(),
                item.getApprovalReason(), item.getApprovedBy(), item.getApprovedAt(),
                item.getApprovalOrigin());
    }

    private ReceptionPhotoDTO toPhotoDTO(ReceptionIntakePhoto photo) {
        return new ReceptionPhotoDTO(photo.getId(), photo.getPhotoUrl(), photo.getContentType(),
                photo.getCreatedAt());
    }

    private List<String> readChecklist(Reception reception) {
        try {
            return objectMapper.readValue(reception.getExteriorChecklist(), new TypeReference<>() { });
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("Stored Reception exterior checklist is invalid JSON", exception);
        }
    }

    private String writeJson(List<String> value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("Could not serialize Reception checklist", exception);
        }
    }

    private List<String> readJsonList(String json) {
        if (json == null || json.isBlank() || "[]".equals(json.trim())) return List.of();
        try {
            return objectMapper.readValue(json, new TypeReference<>() { });
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("Stored Reception inspection selection is invalid JSON", exception);
        }
    }

    private void applyInspectionSelection(Reception reception, String packageCode, List<String> systemCodes) {
        boolean hasPackage = packageCode != null && !packageCode.isBlank();
        boolean hasSystems = systemCodes != null && !systemCodes.isEmpty();
        require(hasPackage == hasSystems, HttpStatus.BAD_REQUEST, "INSPECTION_SELECTION_REQUIRED",
                "Cần chọn đồng thời gói kiểm tra và ít nhất một hệ thống.");
        if (!hasPackage) {
            reception.setInspectionPackageCode(null);
            reception.setInspectionSystemCodes("[]");
            return;
        }
        List<String> normalizedSystems = systemCodes.stream()
                .map(code -> code == null ? "" : code.trim().toUpperCase(Locale.ROOT))
                .toList();
        var quote = inspectionCatalogService.quote(packageCode,
                new com.mekong.workshop.dto.InspectionPackageQuoteRequest(normalizedSystems, "PENDING"));
        reception.setInspectionPackageCode(quote.packageCode());
        reception.setInspectionSystemCodes(writeJson(normalizedSystems));
    }

    private String normalizeVin(String value) {
        String vin = value == null ? "" : value.trim().toUpperCase(Locale.ROOT);
        require(vin.matches("[A-HJ-NPR-Z0-9]{17}"), HttpStatus.BAD_REQUEST,
                "INVALID_VIN", "VIN phải gồm 17 ký tự hợp lệ.");
        return vin;
    }

    private String normalizePlate(String value) {
        String plate = value == null ? "" : value.trim().toUpperCase(Locale.ROOT)
                .replaceAll("[^A-Z0-9]", "");
        require(!plate.isBlank() && plate.length() <= 16, HttpStatus.BAD_REQUEST,
                "INVALID_LICENSE_PLATE", "Biển số xe không hợp lệ.");
        return plate;
    }

    private String normalizePhone(String value) {
        String phone = value == null ? "" : value.replaceAll("[^0-9]", "");
        require(phone.length() >= 9 && phone.length() <= 15, HttpStatus.BAD_REQUEST,
                "INVALID_PHONE", "Số điện thoại không hợp lệ.");
        return phone;
    }

    private String normalizeModel(String value) {
        return VehicleModelCodes.normalize(value);
    }

    private List<String> parseStatuses(String status) {
        if (!hasText(status)) {
            return List.of();
        }
        List<String> statuses = java.util.Arrays.stream(status.split(","))
                .map(String::trim)
                .filter(value -> !value.isEmpty())
                .map(value -> value.toUpperCase(Locale.ROOT))
                .distinct()
                .toList();
        require(statuses.stream().allMatch(Set.of("CHECKING", "WAITING", "RECEIVED", "CANCELLED")::contains),
                HttpStatus.BAD_REQUEST, "INVALID_RECEPTION_STATUS",
                "status chỉ nhận CHECKING, WAITING, RECEIVED hoặc CANCELLED.");
        return statuses;
    }

    private boolean isInspectionRequest(String note) {
        if (note == null) {
            return false;
        }
        String normalized = note.toUpperCase(Locale.ROOT);
        return normalized.contains("[CHỈ KIỂM TRA]") || normalized.contains("INSPECTION");
    }

    private ServiceRequestItem createInspectionDiagnosticItem(Reception reception) {
        ServiceRequestItem item = new ServiceRequestItem();
        item.setReceptionId(reception.getId());
        item.setItemType("DIAGNOSTIC");
        item.setItemCode("CUSTOMER_INSPECTION");
        item.setNameSnapshot("Kiểm tra, chẩn đoán theo yêu cầu khách hàng");
        item.setDescription("Yêu cầu chỉ kiểm tra; chưa có yêu cầu sửa chữa.");
        item.setDiagnosisStatus("NOT_STARTED");
        item.setApprovalStatus("PENDING_APPROVAL");
        item.setRepairAuthorized(false);
        return item;
    }

    private OffsetDateTime toOffsetDateTime(LocalDateTime value) {
        return value == null ? null : value.atZone(VIETNAM_ZONE).toOffsetDateTime();
    }

    private int countPresent(String... values) {
        int count = 0;
        for (String value : values) {
            if (hasText(value)) {
                count++;
            }
        }
        return count;
    }

    private boolean hasText(String value) {
        return value != null && !value.isBlank();
    }

    private String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private String requiredText(String value, String code, String message) {
        require(hasText(value), HttpStatus.BAD_REQUEST, code, message);
        return value.trim();
    }

    private String typeLabel(String type) {
        return switch (type) {
            case "REPAIR" -> "Sửa chữa";
            case "DIAGNOSTIC" -> "Kiểm tra / chẩn đoán";
            case "PARTS" -> "Thay phụ tùng";
            case "OUT_OF_SCOPE" -> "Ngoài phạm vi";
            default -> type;
        };
    }

    private LocalDateTime now() {
        return LocalDateTime.now(VIETNAM_ZONE);
    }

    private void require(boolean condition, HttpStatus status, String code, String message) {
        if (!condition) {
            throw business(status, code, message);
        }
    }

    private BusinessException business(HttpStatus status, String code, String message) {
        return new BusinessException(status, code, message);
    }
}
