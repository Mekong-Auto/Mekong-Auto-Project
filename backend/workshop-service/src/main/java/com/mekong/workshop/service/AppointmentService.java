package com.mekong.workshop.service;

import com.mekong.workshop.config.WorkshopCustomerIdentity;
import com.mekong.workshop.dto.AppointmentActionRequest;
import com.mekong.workshop.dto.AppointmentAvailabilityDTO;
import com.mekong.workshop.dto.AppointmentAvailabilityRequest;
import com.mekong.workshop.dto.AppointmentDayAvailabilityDTO;
import com.mekong.workshop.dto.AppointmentDayAvailabilityRequest;
import com.mekong.workshop.dto.AppointmentCreateRequest;
import com.mekong.workshop.dto.AppointmentItemRequest;
import com.mekong.workshop.dto.AppointmentItemResponseDTO;
import com.mekong.workshop.dto.AppointmentRescheduleRequest;
import com.mekong.workshop.dto.AppointmentReminderRequest;
import com.mekong.workshop.dto.AppointmentRequestMode;
import com.mekong.workshop.dto.AppointmentResponseDTO;
import com.mekong.workshop.dto.InspectionPackageQuoteRequest;
import com.mekong.workshop.dto.InspectionPackageQuoteResponse;
import com.mekong.workshop.entity.Appointment;
import com.mekong.workshop.entity.AppointmentHistory;
import com.mekong.workshop.entity.AppointmentReminder;
import com.mekong.workshop.entity.AppointmentItem;
import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.entity.MaintenancePackage;
import com.mekong.workshop.entity.MaintenancePackageOperation;
import com.mekong.workshop.entity.ServiceBay;
import com.mekong.workshop.entity.ServiceOperation;
import com.mekong.workshop.entity.WorkshopBusinessHours;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.repository.AppointmentHistoryRepository;
import com.mekong.workshop.repository.AppointmentItemRepository;
import com.mekong.workshop.repository.AppointmentRepository;
import com.mekong.workshop.repository.AppointmentReminderRepository;
import com.mekong.workshop.repository.AppointmentReminderSummary;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.repository.MaintenancePackageOperationRepository;
import com.mekong.workshop.repository.MaintenancePackageRepository;
import com.mekong.workshop.repository.ServiceBayRepository;
import com.mekong.workshop.repository.ServiceOperationRepository;
import com.mekong.workshop.repository.WorkshopBusinessHoursRepository;
import com.mekong.workshop.repository.WorkshopHolidayRepository;
import com.mekong.workshop.repository.WorkshopPersonnelRepository;
import com.mekong.workshop.util.VehicleModelCodes;
import com.mekong.workshop.util.WorkshopPersonnelIdentity;
import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class AppointmentService {
    private static final ZoneId VIETNAM_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final int SLOT_MINUTES = 30;
    private static final int MINIMUM_LEAD_MINUTES = 30;
    private static final Set<String> ACTIVE_STATUSES =
            Set.of("PENDING_CONFIRMATION", "CONFIRMED", "ARRIVED");
    @Value("${workshop.appointment.no-show-grace-minutes:15}")
    private int noShowGraceMinutes = 15;

    @Value("${workshop.appointment.arrival-tolerance-minutes:15}")
    private int arrivalToleranceMinutes = 15;

    @Value("${workshop.appointment.reminder-grace-minutes:60}")
    private int reminderGraceMinutes = 60;

    @Autowired
    private AppointmentRepository appointmentRepository;

    @Autowired
    private CustomerVehicleRepository customerVehicleRepository;

    @Autowired
    private ServiceBayRepository serviceBayRepository;

    @Autowired
    private AppointmentItemRepository appointmentItemRepository;

    @Autowired
    private AppointmentHistoryRepository appointmentHistoryRepository;

    @Autowired
    private AppointmentReminderRepository appointmentReminderRepository;

    @Autowired
    private MaintenancePackageRepository maintenancePackageRepository;

    @Autowired
    private MaintenancePackageOperationRepository maintenancePackageOperationRepository;

    @Autowired
    private ServiceOperationRepository serviceOperationRepository;

    @Autowired
    private WorkshopBusinessHoursRepository businessHoursRepository;

    @Autowired
    private WorkshopHolidayRepository holidayRepository;

    @Autowired
    private WorkshopPersonnelRepository workshopPersonnelRepository;

    @Autowired
    private InspectionCatalogService inspectionCatalogService;

    @Autowired
    private com.fasterxml.jackson.databind.ObjectMapper objectMapper;

    @PostConstruct
    void validateTimingConfiguration() {
        if (noShowGraceMinutes < 0 || arrivalToleranceMinutes < 0 || reminderGraceMinutes < 0) {
            throw new IllegalStateException("Workshop appointment timing thresholds must be non-negative");
        }
    }

    @Transactional
    public AppointmentResponseDTO createAppointment(AppointmentCreateRequest request, Authentication authentication) {
        require(request != null, HttpStatus.BAD_REQUEST, "APPOINTMENT_INVALID",
                "Thông tin lịch hẹn không hợp lệ.");
        String role = actorRole(authentication);
        requireRole(role, "CUSTOMER", "SERVICE_ADVISOR");
        UUID authenticatedCustomerId = WorkshopCustomerIdentity.customerId(authentication);
        UUID customerId = "CUSTOMER".equals(role) ? authenticatedCustomerId : request.customerId();
        require(customerId != null, HttpStatus.BAD_REQUEST, "CUSTOMER_ID_REQUIRED",
                "Vui lòng chọn khách hàng cho lịch hẹn.");

        String vin = normalizeVin(request.vin());
        CustomerVehicle vehicle = validateVehicleOwnership(vin, customerId);
        String modelCode = normalizeModel(vehicle.getModelCode());
        require(modelCode != null && VehicleModelCodes.SUPPORTED.contains(modelCode), HttpStatus.UNPROCESSABLE_ENTITY,
                "UNSUPPORTED_VEHICLE_MODEL", "Xe không thuộc danh mục model được hỗ trợ đặt lịch.");
        String serviceType = normalizeServiceType(request.serviceType());
        String inspectionPackageCode = trimToNull(request.inspectionPackageCode());
        List<String> inspectionSystemCodes = normalizeInspectionSystemCodes(request.systemCodes());
        if (inspectionPackageCode != null || !inspectionSystemCodes.isEmpty()) {
            require(inspectionPackageCode != null && !inspectionSystemCodes.isEmpty(),
                    HttpStatus.BAD_REQUEST, "INSPECTION_SELECTION_REQUIRED",
                    "Cần chọn cả gói và ít nhất một hệ thống kiểm tra.");
            require("INSPECTION_PACKAGE".equals(serviceType), HttpStatus.BAD_REQUEST,
                    "INSPECTION_SERVICE_TYPE_REQUIRED",
                    "Gói kiểm tra chỉ áp dụng cho lịch INSPECTION_PACKAGE.");
            InspectionPackageQuoteResponse quote = inspectionCatalogService.quote(
                    inspectionPackageCode, new InspectionPackageQuoteRequest(inspectionSystemCodes, "PENDING"));
            inspectionPackageCode = quote.packageCode();
        } else {
            require(!"INSPECTION_PACKAGE".equals(serviceType), HttpStatus.BAD_REQUEST,
                    "INSPECTION_SELECTION_REQUIRED",
                    "Lịch kiểm tra gói cần mã gói và danh sách hệ thống.");
        }
        AppointmentRequestMode requestMode = request.requestMode();
        if ("GENERAL_REPAIR".equals(serviceType)) {
            require(requestMode != null, HttpStatus.BAD_REQUEST, "REQUEST_MODE_REQUIRED",
                    "Hình thức yêu cầu là bắt buộc với lịch sửa chữa chung.");
        } else {
            require(requestMode == null, HttpStatus.BAD_REQUEST, "REQUEST_MODE_NOT_APPLICABLE",
                    "Hình thức yêu cầu chỉ áp dụng cho lịch sửa chữa chung.");
        }
        ResolvedItems resolvedItems = resolveItems(request.items(), modelCode);
        if (requestMode == AppointmentRequestMode.INSPECTION) {
            ServiceOperation inspectionFee = serviceOperationRepository
                    .findByOperationCodeAndActiveTrue("INSPECTION_FEE")
                    .orElseThrow(() -> business(HttpStatus.SERVICE_UNAVAILABLE, "INSPECTION_FEE_UNAVAILABLE",
                            "Chưa cấu hình thao tác phí kiểm tra."));
            String inspectionFeeModel = normalizeModel(inspectionFee.getModel());
            require(inspectionFeeModel == null
                            || modelCode.equalsIgnoreCase(inspectionFeeModel),
                    HttpStatus.UNPROCESSABLE_ENTITY, "INSPECTION_FEE_NOT_APPLICABLE",
                    "Phí kiểm tra không áp dụng cho model xe đã chọn.");
            List<ResolvedItem> inspectionItems = new ArrayList<>(resolvedItems.items());
            inspectionItems.add(new ResolvedItem("OPERATION", inspectionFee.getOperationCode(),
                    inspectionFee.getName(), operationDurationMinutes(inspectionFee)));
            int priorDuration = resolvedItems.items().isEmpty() ? 0 : resolvedItems.durationMinutes();
            resolvedItems = new ResolvedItems(List.copyOf(inspectionItems),
                    roundUpToSlot(priorDuration + operationDurationMinutes(inspectionFee)),
                    resolvedItems.hasPackage());
        }
        if (resolvedItems.hasPackage() && !"PERIODIC_MAINTENANCE".equals(serviceType)) {
            throw business(HttpStatus.BAD_REQUEST, "INVALID_SERVICE_TYPE",
                    "Gói bảo dưỡng chỉ áp dụng cho lịch bảo dưỡng định kỳ.");
        }

        LocalDateTime requestedDate = request.appointmentDate();
        validateSlotTime(requestedDate);
        AvailabilityCheck availability = evaluateAvailability(
                vin, requestedDate, resolvedItems.durationMinutes(), null, true);
        requireAvailable(availability);

        Appointment appointment = new Appointment();
        appointment.setVin(vin);
        appointment.setCustomerId(customerId);
        appointment.setServiceAdvisorId("SERVICE_ADVISOR".equals(role)
                ? resolveAdvisorId(authentication) : null);
        appointment.setAppointmentDate(requestedDate);
        appointment.setMileageMilestone(validateMileage(request.mileageMilestone()));
        appointment.setServiceType(serviceType);
        appointment.setRequestMode(requestMode == null ? null : requestMode.name());
        appointment.setStatus("CUSTOMER".equals(role) ? "PENDING_CONFIRMATION" : "CONFIRMED");
        appointment.setNote(trimToNull(request.note()));
        appointment.setLicensePlate(vehicle.getLicensePlate());
        appointment.setAppointmentCode(generateAppointmentCode());
        appointment.setEstimatedDurationMinutes(resolvedItems.durationMinutes());
        appointment.setInspectionPackageCode(inspectionPackageCode);
        appointment.setInspectionSystemCodes(
                inspectionSystemCodes.isEmpty() ? "[]" : writeJson(inspectionSystemCodes));

        Appointment saved = appointmentRepository.save(appointment);
        for (ResolvedItem resolvedItem : resolvedItems.items()) {
            AppointmentItem item = new AppointmentItem();
            item.setAppointmentId(saved.getId());
            item.setItemType(resolvedItem.type());
            item.setItemCode(resolvedItem.code());
            item.setNameSnapshot(resolvedItem.name());
            item.setEstimatedDurationMinutes(resolvedItem.durationMinutes());
            appointmentItemRepository.save(item);
        }
        record(saved, "CREATED", null, saved.getStatus(), null, saved.getAppointmentDate(),
                authentication, null);
        return toResponse(saved, vehicle, resolvedItems.items().stream()
                .map(ResolvedItem::toResponse).toList());
    }

    @Transactional(readOnly = true)
    public AppointmentAvailabilityDTO checkAvailability(
            AppointmentAvailabilityRequest request, Authentication authentication) {
        require(request != null, HttpStatus.BAD_REQUEST, "APPOINTMENT_INVALID",
                "Thông tin kiểm tra khung giờ không hợp lệ.");
        String role = actorRole(authentication);
        requireRole(role, "CUSTOMER", "SERVICE_ADVISOR");
        UUID customerId = "CUSTOMER".equals(role)
                ? WorkshopCustomerIdentity.customerId(authentication) : request.customerId();
        require(customerId != null, HttpStatus.BAD_REQUEST, "CUSTOMER_ID_REQUIRED",
                "Vui lòng chọn khách hàng để kiểm tra khung giờ.");
        String vin = normalizeVin(request.vin());
        CustomerVehicle vehicle = validateVehicleOwnership(vin, customerId);
        String modelCode = normalizeModel(vehicle.getModelCode());
        require(modelCode != null && VehicleModelCodes.SUPPORTED.contains(modelCode), HttpStatus.UNPROCESSABLE_ENTITY,
                "UNSUPPORTED_VEHICLE_MODEL", "Xe không thuộc danh mục model được hỗ trợ đặt lịch.");
        ResolvedItems items = resolveItems(request.items(), modelCode);
        validateSlotTime(request.appointmentDate());

        AvailabilityCheck check = evaluateAvailability(
                vin, request.appointmentDate(), items.durationMinutes(), null, false);
        return new AppointmentAvailabilityDTO(request.appointmentDate(), items.durationMinutes(),
                check.capacity(), check.maxOccupied(), check.status(), check.reason());
    }

    @Transactional(readOnly = true)
    public AppointmentDayAvailabilityDTO checkDayAvailability(
            AppointmentDayAvailabilityRequest request, Authentication authentication) {
        require(request != null, HttpStatus.BAD_REQUEST, "APPOINTMENT_INVALID",
                "Thông tin kiểm tra khung giờ không hợp lệ.");
        String role = actorRole(authentication);
        requireRole(role, "CUSTOMER", "SERVICE_ADVISOR");
        UUID customerId = "CUSTOMER".equals(role)
                ? WorkshopCustomerIdentity.customerId(authentication) : request.customerId();
        require(customerId != null, HttpStatus.BAD_REQUEST, "CUSTOMER_ID_REQUIRED",
                "Vui lòng chọn khách hàng để kiểm tra khung giờ.");
        String vin = normalizeVin(request.vin());
        CustomerVehicle vehicle = validateVehicleOwnership(vin, customerId);
        String modelCode = normalizeModel(vehicle.getModelCode());
        require(modelCode != null && VehicleModelCodes.SUPPORTED.contains(modelCode), HttpStatus.UNPROCESSABLE_ENTITY,
                "UNSUPPORTED_VEHICLE_MODEL", "Xe không thuộc danh mục model được hỗ trợ đặt lịch.");
        ResolvedItems items = resolveItems(request.items(), modelCode);
        short weekday = (short) request.date().getDayOfWeek().getValue();
        WorkshopBusinessHours hours = businessHoursRepository.findById(weekday).orElse(null);
        if (hours == null || !hours.isOpen() || hours.getOpenAt() == null || hours.getCloseAt() == null) {
            return new AppointmentDayAvailabilityDTO(request.date(), SLOT_MINUTES, List.of());
        }

        List<ServiceBay> activeBays = serviceBayRepository.findAll().stream()
                .filter(ServiceBay::isActive).toList();
        int openMinute = hours.getOpenAt().getHour() * 60 + hours.getOpenAt().getMinute();
        int closeMinute = hours.getCloseAt().getHour() * 60 + hours.getCloseAt().getMinute();
        int firstSlotMinute = ((openMinute + SLOT_MINUTES - 1) / SLOT_MINUTES) * SLOT_MINUTES;
        List<AppointmentAvailabilityDTO> slots = new ArrayList<>();
        for (int slotMinute = firstSlotMinute;
             slotMinute + SLOT_MINUTES <= closeMinute;
             slotMinute += SLOT_MINUTES) {
            LocalDateTime appointmentDate = request.date().atTime(
                    LocalTime.of(slotMinute / 60, slotMinute % 60));
            AvailabilityCheck check = evaluateAvailability(
                    vin, appointmentDate, items.durationMinutes(), null, activeBays);
            slots.add(new AppointmentAvailabilityDTO(
                    appointmentDate, items.durationMinutes(), check.capacity(), check.maxOccupied(),
                    check.status(), check.reason()));
        }
        return new AppointmentDayAvailabilityDTO(request.date(), SLOT_MINUTES, slots);
    }

    private void requireStaff(Authentication authentication, String... allowedRoles) {
        requireRole(actorRole(authentication), allowedRoles);
    }

    private void requireRole(String role, String... allowedRoles) {
        if (!List.of(allowedRoles).contains(role)) {
            throw business(HttpStatus.FORBIDDEN, "FORBIDDEN",
                    "Vai trò không được phép thực hiện thao tác lịch hẹn này.");
        }
    }

    @Transactional(readOnly = true)
    public Page<AppointmentResponseDTO> getByCustomerId(UUID customerId, Pageable pageable) {
        if (customerId == null) {
            throw business(HttpStatus.FORBIDDEN, "CUSTOMER_ID_REQUIRED",
                    "Tài khoản khách hàng chưa được liên kết với chủ xe.");
        }
        Page<Appointment> page = appointmentRepository.findByCustomerId(customerId, pageable);
        return new PageImpl<>(toResponses(page.getContent()), pageable, page.getTotalElements());
    }

    @Transactional(readOnly = true)
    public List<AppointmentResponseDTO> getAppointmentViews(String vin) {
        List<Appointment> appointments = vin == null || vin.isBlank()
                ? appointmentRepository.findAll()
                : appointmentRepository.findByVin(normalizeVin(vin));
        return toResponses(appointments);
    }

    @Transactional(readOnly = true)
    public List<AppointmentHistory> getHistory(UUID id, Authentication authentication) {
        Appointment appointment = appointmentRepository.findById(id)
                .orElseThrow(() -> business(HttpStatus.NOT_FOUND, "APPOINTMENT_NOT_FOUND",
                        "Không tìm thấy lịch hẹn."));
        String role = actorRole(authentication);
        if ("CUSTOMER".equals(role)) {
            UUID customerId = WorkshopCustomerIdentity.customerId(authentication);
            if (!appointment.getCustomerId().equals(customerId)) {
                throw business(HttpStatus.NOT_FOUND, "APPOINTMENT_NOT_FOUND", "Không tìm thấy lịch hẹn.");
            }
        }
        return appointmentHistoryRepository.findByAppointmentIdOrderByChangedAtAscIdAsc(id);
    }

    @Transactional
    public AppointmentResponseDTO confirm(UUID id, Authentication authentication) {
        requireStaff(authentication, "SERVICE_ADVISOR");
        Appointment appointment = findForUpdate(id);
        appointment.setServiceAdvisorId(resolveAdvisorId(authentication));
        transition(appointment, "PENDING_CONFIRMATION", "CONFIRMED", "CONFIRMED",
                authentication, null);
        return responseAfterSave(appointment);
    }

    @Transactional
    public AppointmentResponseDTO markArrived(UUID id, Authentication authentication) {
        requireStaff(authentication, "SERVICE_ADVISOR", "FOREMAN_QC");
        Appointment appointment = findForUpdate(id);
        require("CONFIRMED".equals(appointment.getStatus()), HttpStatus.CONFLICT,
                "APPOINTMENT_INVALID_STATE", "Chỉ lịch đã xác nhận mới được check-in.");
        String previousStatus = appointment.getStatus();
        LocalDateTime arrivedAt = LocalDateTime.now(VIETNAM_ZONE);
        long offsetMinutes = Duration.between(appointment.getAppointmentDate(), arrivedAt).toMinutes();
        int earlyMinutes = Math.toIntExact(Math.max(0, -offsetMinutes));
        int lateMinutes = Math.toIntExact(Math.max(0, offsetMinutes));
        String punctualityStatus = earlyMinutes > arrivalToleranceMinutes ? "EARLY"
                : lateMinutes > arrivalToleranceMinutes ? "LATE" : "ON_TIME";

        appointment.setStatus("ARRIVED");
        appointment.setCheckedInAt(arrivedAt);
        appointment.setEarlyMinutes(earlyMinutes);
        appointment.setLateMinutes(lateMinutes);
        appointment.setPunctualityStatus(punctualityStatus);
        appointmentRepository.save(appointment);
        record(appointment, "ARRIVED", previousStatus, "ARRIVED",
                appointment.getAppointmentDate(), appointment.getAppointmentDate(), authentication, null);
        return responseAfterSave(appointment);
    }

    @Transactional
    public AppointmentResponseDTO markNoShow(
            UUID id, AppointmentActionRequest request, Authentication authentication) {
        requireStaff(authentication, "SERVICE_ADVISOR", "FOREMAN_QC");
        Appointment appointment = findForUpdate(id);
        String reason = requiredReason(request == null ? null : request.reason(), "NO_SHOW_REASON_REQUIRED");
        String previousStatus = appointment.getStatus();
        require(Set.of("PENDING_CONFIRMATION", "CONFIRMED").contains(previousStatus), HttpStatus.CONFLICT,
                "APPOINTMENT_INVALID_STATE",
                "Chỉ lịch đang chờ xác nhận hoặc đã xác nhận mới được đánh dấu NO_SHOW.");
        require(!LocalDateTime.now(VIETNAM_ZONE).isBefore(
                        appointment.getAppointmentDate().plusMinutes(noShowGraceMinutes)),
                HttpStatus.CONFLICT, "NO_SHOW_TOO_EARLY",
                "Chỉ được đánh dấu NO_SHOW sau giờ hẹn ít nhất " + noShowGraceMinutes + " phút.");
        transition(appointment, previousStatus, "NO_SHOW", "NO_SHOW", authentication, reason);
        return responseAfterSave(appointment);
    }

    @Transactional
    public AppointmentResponseDTO cancel(
            UUID id, AppointmentActionRequest request, Authentication authentication) {
        Appointment appointment = findForUpdate(id);
        String role = actorRole(authentication);
        requireRole(role, "CUSTOMER", "SERVICE_ADVISOR");
        String reason = request == null || request.reason() == null || request.reason().isBlank()
                ? "Cancelled by " + role + " through appointment API"
                : requiredReason(request.reason(), "CANCEL_REASON_REQUIRED");
        require(Set.of("PENDING_CONFIRMATION", "CONFIRMED").contains(appointment.getStatus()),
                HttpStatus.CONFLICT, "APPOINTMENT_INVALID_STATE",
                "Chỉ lịch đang chờ xác nhận hoặc đã xác nhận mới được hủy.");
        if ("CUSTOMER".equals(role)) {
            UUID customerId = WorkshopCustomerIdentity.customerId(authentication);
            if (!appointment.getCustomerId().equals(customerId)) {
                throw business(HttpStatus.NOT_FOUND, "APPOINTMENT_NOT_FOUND", "Không tìm thấy lịch hẹn.");
            }
        }
        String previousStatus = appointment.getStatus();
        appointment.setStatus("CANCELLED");
        appointmentRepository.save(appointment);
        record(appointment, "CANCELLED", previousStatus, "CANCELLED",
                appointment.getAppointmentDate(), appointment.getAppointmentDate(), authentication, reason);
        return responseAfterSave(appointment);
    }

    @Transactional
    public AppointmentResponseDTO remind(UUID id, AppointmentReminderRequest request,
                                         Authentication authentication) {
        require(request != null, HttpStatus.BAD_REQUEST, "APPOINTMENT_REMINDER_INVALID",
                "Thông tin nhắc lịch không hợp lệ.");
        String role = actorRole(authentication);
        requireRole(role, "SERVICE_ADVISOR", "FOREMAN_QC");
        Appointment appointment = appointmentRepository.findByIdForUpdate(id)
                .orElseThrow(() -> business(HttpStatus.NOT_FOUND, "APPOINTMENT_NOT_FOUND",
                        "Không tìm thấy lịch hẹn."));
        require(Set.of("PENDING_CONFIRMATION", "CONFIRMED").contains(appointment.getStatus()),
                HttpStatus.CONFLICT, "APPOINTMENT_INVALID_STATE",
                "Chỉ có thể nhắc lịch đang chờ xác nhận hoặc đã xác nhận.");

        LocalDateTime now = LocalDateTime.now(VIETNAM_ZONE);
        AppointmentReminder previous = appointmentReminderRepository
                .findFirstByAppointmentIdOrderByRemindedAtDescIdDesc(id).orElse(null);
        LocalDateTime lastRescheduledAt = appointmentHistoryRepository
                .findFirstByAppointmentIdAndEventTypeOrderByChangedAtDescIdDesc(id, "RESCHEDULED")
                .map(AppointmentHistory::getChangedAt).orElse(null);
        boolean remindedWithinGrace = previous != null
                && previous.getRemindedAt().plusMinutes(reminderGraceMinutes).isAfter(now);
        boolean remindedSinceReschedule = previous != null && lastRescheduledAt != null
                && !previous.getRemindedAt().isBefore(lastRescheduledAt);
        if (remindedWithinGrace || remindedSinceReschedule) {
            throw new BusinessException(HttpStatus.CONFLICT, "REMINDER_RECENT",
                    "Lịch hẹn vừa được nhắc gần đây.", Map.of(
                    "lastRemindedBy", previous.getRemindedBy(),
                    "lastRemindedAt", previous.getRemindedAt()));
        }

        AppointmentReminder reminder = new AppointmentReminder();
        reminder.setAppointmentId(id);
        reminder.setChannel(request.channel().name());
        reminder.setResult(request.result().name());
        reminder.setNote(trimToNull(request.note()));
        reminder.setRemindedBy(authentication.getName());
        reminder.setRemindedAt(now);
        appointmentReminderRepository.save(reminder);
        record(appointment, "REMINDED", appointment.getStatus(), appointment.getStatus(),
                appointment.getAppointmentDate(), appointment.getAppointmentDate(), authentication,
                "channel=" + request.channel().name() + "; result=" + request.result().name());
        return responseAfterSave(appointment);
    }

    @Transactional
    public AppointmentResponseDTO reschedule(
            UUID id, AppointmentRescheduleRequest request, Authentication authentication) {
        Appointment appointment = findForUpdate(id);
        require(request != null, HttpStatus.BAD_REQUEST, "APPOINTMENT_DATE_REQUIRED",
                "Thời gian hẹn mới là bắt buộc.");
        String role = actorRole(authentication);
        requireRole(role, "CUSTOMER", "SERVICE_ADVISOR");
        String reason = request == null || request.reason() == null || request.reason().isBlank()
                ? "Rescheduled by " + role + " through appointment API"
                : requiredReason(request.reason(), "RESCHEDULE_REASON_REQUIRED");
        if ("CUSTOMER".equals(role)) {
            UUID customerId = WorkshopCustomerIdentity.customerId(authentication);
            if (!appointment.getCustomerId().equals(customerId)) {
                throw business(HttpStatus.NOT_FOUND, "APPOINTMENT_NOT_FOUND", "Không tìm thấy lịch hẹn.");
            }
        }
        require(Set.of("PENDING_CONFIRMATION", "CONFIRMED").contains(appointment.getStatus()),
                HttpStatus.CONFLICT, "APPOINTMENT_INVALID_STATE",
                "Chỉ lịch đang chờ xác nhận hoặc đã xác nhận mới được đổi lịch.");
        LocalDateTime newDate = request.appointmentDate();
        validateSlotTime(newDate);
        List<ServiceBay> activeBays = serviceBayRepository.lockActiveBays();
        AvailabilityCheck availability = evaluateAvailability(
                appointment.getVin(), newDate, appointment.getEstimatedDurationMinutes(), id, activeBays);
        requireAvailable(availability);

        LocalDateTime oldDate = appointment.getAppointmentDate();
        appointment.setAppointmentDate(newDate);
        appointmentRepository.save(appointment);
        record(appointment, "RESCHEDULED", appointment.getStatus(), appointment.getStatus(),
                oldDate, newDate, authentication, reason);
        return responseAfterSave(appointment);
    }

    private void transition(Appointment appointment, String expected, String target,
                            String eventType, Authentication authentication, String reason) {
        require(expected.equals(appointment.getStatus()), HttpStatus.CONFLICT,
                "APPOINTMENT_INVALID_STATE", "Không thể chuyển lịch hẹn từ trạng thái hiện tại.");
        String previousStatus = appointment.getStatus();
        appointment.setStatus(target);
        appointmentRepository.save(appointment);
        record(appointment, eventType, previousStatus, target,
                appointment.getAppointmentDate(), appointment.getAppointmentDate(), authentication, reason);
    }

    private AvailabilityCheck evaluateAvailability(
            String vin, LocalDateTime appointmentDate, int durationMinutes, UUID excludedId, boolean lockBays) {
        List<ServiceBay> bays = lockBays
                ? serviceBayRepository.lockActiveBays()
                : serviceBayRepository.findAll().stream().filter(ServiceBay::isActive).toList();
        return evaluateAvailability(vin, appointmentDate, durationMinutes, excludedId, bays);
    }

    private AvailabilityCheck evaluateAvailability(
            String vin, LocalDateTime appointmentDate, int durationMinutes, UUID excludedId,
            List<ServiceBay> activeBays) {
        LocalDateTime now = LocalDateTime.now(VIETNAM_ZONE);
        if (appointmentDate == null || appointmentDate.isBefore(now.plusMinutes(MINIMUM_LEAD_MINUTES))) {
            return unavailable(durationMinutes, activeBays.size(), "MINIMUM_LEAD_TIME");
        }
        if (!isInsideBusinessHours(appointmentDate, durationMinutes)) {
            return unavailable(durationMinutes, activeBays.size(), "OUTSIDE_BUSINESS_HOURS");
        }
        if (holidayRepository.existsById(appointmentDate.toLocalDate())) {
            return unavailable(durationMinutes, activeBays.size(), "WORKSHOP_HOLIDAY");
        }
        if (activeBays.isEmpty()) {
            return unavailable(durationMinutes, 0, "WORKSHOP_NOT_READY");
        }

        LocalDateTime end = appointmentDate.plusMinutes(durationMinutes);
        if (appointmentRepository.existsOverlappingAppointmentForVin(
                vin, appointmentDate, end, List.copyOf(ACTIVE_STATUSES), excludedId)) {
            return unavailable(durationMinutes, activeBays.size(), "VEHICLE_ALREADY_BOOKED");
        }
        int maxOccupied = 0;
        for (LocalDateTime slot = appointmentDate; slot.isBefore(end); slot = slot.plusMinutes(SLOT_MINUTES)) {
            long occupied = appointmentRepository.countOverlappingAppointments(
                    slot, slot.plusMinutes(SLOT_MINUTES), List.copyOf(ACTIVE_STATUSES), excludedId);
            maxOccupied = Math.max(maxOccupied, (int) occupied);
            if (occupied >= activeBays.size()) {
                return new AvailabilityCheck("FULL", "SLOT_FULL", activeBays.size(), maxOccupied, durationMinutes);
            }
        }
        return new AvailabilityCheck("AVAILABLE", null, activeBays.size(), maxOccupied, durationMinutes);
    }

    private AvailabilityCheck unavailable(int durationMinutes, int capacity, String reason) {
        return new AvailabilityCheck("UNAVAILABLE", reason, capacity, 0, durationMinutes);
    }

    private boolean isInsideBusinessHours(LocalDateTime start, int durationMinutes) {
        short weekday = (short) start.getDayOfWeek().getValue();
        WorkshopBusinessHours hours = businessHoursRepository.findById(weekday).orElse(null);
        if (hours == null || !hours.isOpen() || hours.getOpenAt() == null || hours.getCloseAt() == null) {
            return false;
        }
        LocalDateTime end = start.plusMinutes(durationMinutes);
        return !start.toLocalTime().isBefore(hours.getOpenAt())
                && !end.toLocalTime().isAfter(hours.getCloseAt())
                && start.toLocalDate().equals(end.toLocalDate());
    }

    private void requireAvailable(AvailabilityCheck availability) {
        if ("AVAILABLE".equals(availability.status())) {
            return;
        }
        if ("SLOT_FULL".equals(availability.reason())
                || "VEHICLE_ALREADY_BOOKED".equals(availability.reason())) {
            throw business(HttpStatus.CONFLICT, availability.reason(),
                    "Khung giờ bị trùng hoặc đã đủ công suất. Vui lòng chọn giờ khác.");
        }
        HttpStatus status = "WORKSHOP_NOT_READY".equals(availability.reason())
                ? HttpStatus.SERVICE_UNAVAILABLE : HttpStatus.UNPROCESSABLE_ENTITY;
        throw business(status, availability.reason(), "Khung giờ không khả dụng theo lịch hoạt động của xưởng.");
    }

    private ResolvedItems resolveItems(List<AppointmentItemRequest> requestedItems, String modelCode) {
        if (requestedItems == null || requestedItems.isEmpty()) {
            return new ResolvedItems(List.of(), SLOT_MINUTES, false);
        }
        require(requestedItems.size() <= 20, HttpStatus.BAD_REQUEST,
                "TOO_MANY_APPOINTMENT_ITEMS", "Một lịch hẹn không được vượt quá 20 hạng mục.");

        List<ResolvedItem> resolved = new ArrayList<>();
        Set<String> selectedOperationCodes = new HashSet<>();
        int totalDuration = 0;
        for (AppointmentItemRequest requested : requestedItems) {
            require(requested != null && requested.type() != null && requested.code() != null
                            && !requested.code().isBlank(),
                    HttpStatus.BAD_REQUEST, "INVALID_APPOINTMENT_ITEM", "Hạng mục đặt lịch không hợp lệ.");
            String type = requested.type().trim().toUpperCase(Locale.ROOT);
            String code = requested.code().trim().toUpperCase(Locale.ROOT);
            if ("MAINTENANCE_PACKAGE".equals(type)) {
                MaintenancePackage maintenancePackage = maintenancePackageRepository
                        .findByCodeIgnoreCaseAndActiveTrue(code)
                        .orElseThrow(() -> business(HttpStatus.BAD_REQUEST, "MAINTENANCE_PACKAGE_NOT_FOUND",
                                "Không tìm thấy gói bảo dưỡng đang hoạt động."));
                List<MaintenancePackageOperation> links =
                        maintenancePackageOperationRepository
                                .findByMaintenancePackageIdOrderBySortOrderAscOperationIdAsc(
                                        maintenancePackage.getId());
                List<UUID> operationIds = links.stream().map(MaintenancePackageOperation::getOperationId)
                        .toList();
                List<ServiceOperation> operations = serviceOperationRepository.findAllById(operationIds).stream()
                        .filter(ServiceOperation::isActive)
                        .filter(operation -> {
                            String operationModel = normalizeModel(operation.getModel());
                            return operationModel == null || modelCode.equalsIgnoreCase(operationModel);
                        })
                        .toList();
                require(!operations.isEmpty(), HttpStatus.UNPROCESSABLE_ENTITY, "PACKAGE_NOT_APPLICABLE",
                        "Gói bảo dưỡng không có thao tác phù hợp với model xe.");
                int packageDuration = operations.stream().mapToInt(this::operationDurationMinutes).sum();
                for (ServiceOperation operation : operations) {
                    require(selectedOperationCodes.add(operation.getOperationCode()), HttpStatus.BAD_REQUEST,
                            "DUPLICATE_APPOINTMENT_OPERATION", "Không được chọn trùng thao tác dịch vụ.");
                }
                int duration = roundUpToSlot(Math.max(SLOT_MINUTES, packageDuration));
                resolved.add(new ResolvedItem("MAINTENANCE_PACKAGE", code, maintenancePackage.getName(), duration));
                totalDuration += duration;
            } else if ("OPERATION".equals(type)) {
                ServiceOperation operation = serviceOperationRepository
                        .findByOperationCodeAndActiveTrue(code)
                        .orElseThrow(() -> business(HttpStatus.BAD_REQUEST, "SERVICE_OPERATION_NOT_FOUND",
                                "Không tìm thấy thao tác dịch vụ đang hoạt động."));
                String operationModel = normalizeModel(operation.getModel());
                require(operationModel == null || modelCode.equalsIgnoreCase(operationModel),
                        HttpStatus.UNPROCESSABLE_ENTITY, "OPERATION_NOT_APPLICABLE",
                        "Thao tác dịch vụ không áp dụng cho model xe đã chọn.");
                require(selectedOperationCodes.add(operation.getOperationCode()), HttpStatus.BAD_REQUEST,
                        "DUPLICATE_APPOINTMENT_OPERATION", "Không được chọn trùng thao tác dịch vụ.");
                int duration = operationDurationMinutes(operation);
                resolved.add(new ResolvedItem("OPERATION", code, operation.getName(), duration));
                totalDuration += duration;
            } else {
                throw business(HttpStatus.BAD_REQUEST, "INVALID_APPOINTMENT_ITEM_TYPE",
                        "Loại hạng mục chỉ được là MAINTENANCE_PACKAGE hoặc OPERATION.");
            }
        }
        return new ResolvedItems(List.copyOf(resolved), roundUpToSlot(totalDuration),
                resolved.stream().anyMatch(item -> "MAINTENANCE_PACKAGE".equals(item.type())));
    }

    private int operationDurationMinutes(ServiceOperation operation) {
        BigDecimal minutes = operation.getStandardLaborHours().multiply(BigDecimal.valueOf(60));
        return Math.max(SLOT_MINUTES, minutes.setScale(0, RoundingMode.CEILING).intValueExact());
    }

    private int roundUpToSlot(int minutes) {
        return ((minutes + SLOT_MINUTES - 1) / SLOT_MINUTES) * SLOT_MINUTES;
    }

    private CustomerVehicle validateVehicleOwnership(String vin, UUID customerId) {
        CustomerVehicle vehicle = customerVehicleRepository.findById(vin)
                .orElseThrow(() -> business(HttpStatus.NOT_FOUND, "VEHICLE_NOT_FOUND",
                        "Không tìm thấy xe trong dữ liệu xưởng."));
        if (!customerId.equals(vehicle.getCustomerId())) {
            throw business(HttpStatus.NOT_FOUND, "VEHICLE_NOT_FOUND",
                    "Không tìm thấy xe này trong tài khoản của bạn.");
        }
        return vehicle;
    }

    private String normalizeVin(String vin) {
        require(vin != null && !vin.isBlank(), HttpStatus.BAD_REQUEST, "VIN_REQUIRED",
                "Vui lòng cung cấp số VIN.");
        String normalized = vin.trim().toUpperCase(Locale.ROOT);
        require(normalized.matches("[A-HJ-NPR-Z0-9]{17}"), HttpStatus.BAD_REQUEST,
                "INVALID_VIN_FORMAT", "VIN phải gồm đúng 17 ký tự hợp lệ.");
        return normalized;
    }

    private String normalizeModel(String model) {
        return VehicleModelCodes.normalize(model);
    }

    private String normalizeServiceType(String serviceType) {
        String normalized = com.mekong.workshop.util.WorkshopServiceTypes.normalizeAppointmentType(serviceType);
        require(normalized != null,
                HttpStatus.BAD_REQUEST, "INVALID_SERVICE_TYPE",
                "Loại lịch hẹn không hợp lệ.");
        return normalized;
    }

    private Integer validateMileage(Integer mileage) {
        require(mileage == null || mileage >= 0, HttpStatus.BAD_REQUEST, "INVALID_MILEAGE",
                "Số km hiện tại không được âm.");
        return mileage;
    }

    private void validateSlotTime(LocalDateTime appointmentDate) {
        require(appointmentDate != null, HttpStatus.BAD_REQUEST, "APPOINTMENT_DATE_REQUIRED",
                "Thời gian hẹn là bắt buộc.");
        int minute = appointmentDate.getMinute();
        require((minute == 0 || minute == 30) && appointmentDate.getSecond() == 0
                        && appointmentDate.getNano() == 0,
                HttpStatus.BAD_REQUEST, "INVALID_SLOT", "Khung giờ chỉ nhận phút 00 hoặc 30.");
    }

    private String generateAppointmentCode() {
        return "APT-" + LocalDate.now(VIETNAM_ZONE).format(DateTimeFormatter.BASIC_ISO_DATE)
                + "-" + UUID.randomUUID().toString().substring(0, 16).toUpperCase(Locale.ROOT);
    }

    private UUID resolveAdvisorId(Authentication authentication) {
        return WorkshopPersonnelIdentity.findActive(
                        authentication, "SERVICE_ADVISOR", workshopPersonnelRepository)
                .map(personnel -> personnel.getId())
                .orElseThrow(() -> business(HttpStatus.FORBIDDEN, "SERVICE_ADVISOR_REQUIRED",
                        "Không thể xác định cố vấn dịch vụ đang hoạt động."));
    }

    private String actorRole(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            throw business(HttpStatus.UNAUTHORIZED, "AUTHENTICATION_REQUIRED",
                    "Vui lòng đăng nhập để thực hiện thao tác.");
        }
        return authentication.getAuthorities().stream()
                .map(authority -> authority.getAuthority())
                .filter(authority -> authority.startsWith("ROLE_"))
                .map(authority -> authority.substring("ROLE_".length()))
                .filter(Set.of("CUSTOMER", "SERVICE_ADVISOR", "FOREMAN_QC")::contains)
                .findFirst()
                .orElseThrow(() -> business(HttpStatus.FORBIDDEN, "FORBIDDEN",
                        "Vai trò không được phép thao tác lịch hẹn."));
    }

    private String requiredReason(String reason, String code) {
        require(reason != null && !reason.isBlank(), HttpStatus.BAD_REQUEST, code,
                "Lý do là bắt buộc.");
        String trimmed = reason.trim();
        require(trimmed.length() <= 1000, HttpStatus.BAD_REQUEST, code,
                "Lý do không được vượt quá 1000 ký tự.");
        return trimmed;
    }

    private String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private List<String> normalizeInspectionSystemCodes(List<String> codes) {
        if (codes == null) return List.of();
        return codes.stream()
                .map(this::trimToNull)
                .filter(Objects::nonNull)
                .map(value -> value.toUpperCase(Locale.ROOT))
                .toList();
    }

    private String writeJson(List<String> value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (com.fasterxml.jackson.core.JsonProcessingException exception) {
            throw new BusinessException(HttpStatus.INTERNAL_SERVER_ERROR,
                    "INSPECTION_SELECTION_SERIALIZATION_FAILED",
                    "Không thể lưu lựa chọn hệ thống kiểm tra.", exception);
        }
    }

    private Appointment findForUpdate(UUID id) {
        return appointmentRepository.findByIdForUpdate(id)
                .orElseThrow(() -> business(HttpStatus.NOT_FOUND, "APPOINTMENT_NOT_FOUND",
                        "Không tìm thấy lịch hẹn."));
    }

    private AppointmentResponseDTO responseAfterSave(Appointment appointment) {
        AppointmentReminderSummary summary = appointmentReminderRepository
                .findSummariesByAppointmentIds(List.of(appointment.getId())).stream().findFirst().orElse(null);
        return toResponse(appointment, appointmentVehicle(appointment), itemResponses(appointment.getId()), summary);
    }

    private CustomerVehicle appointmentVehicle(Appointment appointment) {
        return customerVehicleRepository.findById(appointment.getVin()).orElse(null);
    }

    private List<AppointmentResponseDTO> toResponses(List<Appointment> appointments) {
        if (appointments.isEmpty()) {
            return List.of();
        }
        Map<String, CustomerVehicle> vehicles = customerVehicleRepository.findByVinIn(
                        appointments.stream().map(Appointment::getVin).distinct().toList())
                .stream().collect(Collectors.toMap(CustomerVehicle::getVin, Function.identity()));
        Map<UUID, List<AppointmentItemResponseDTO>> items = appointmentItemRepository
                .findByAppointmentIdInOrderByAppointmentIdAscIdAsc(
                        appointments.stream().map(Appointment::getId).toList())
                .stream().collect(Collectors.groupingBy(AppointmentItem::getAppointmentId,
                        Collectors.mapping(this::itemResponse, Collectors.toList())));
        Map<UUID, AppointmentReminderSummary> reminders = appointments.isEmpty()
                ? Map.of()
                : appointmentReminderRepository.findSummariesByAppointmentIds(
                        appointments.stream().map(Appointment::getId).toList()).stream()
                .collect(Collectors.toMap(AppointmentReminderSummary::getAppointmentId, Function.identity()));
        return appointments.stream().map(appointment -> toResponse(appointment,
                vehicles.get(appointment.getVin()), items.getOrDefault(appointment.getId(), List.of()),
                reminders.get(appointment.getId()))).toList();
    }

    private AppointmentResponseDTO toResponse(
            Appointment appointment, CustomerVehicle vehicle, List<AppointmentItemResponseDTO> items) {
        return toResponse(appointment, vehicle, items, null);
    }

    private AppointmentResponseDTO toResponse(
            Appointment appointment, CustomerVehicle vehicle, List<AppointmentItemResponseDTO> items,
            AppointmentReminderSummary reminder) {
        LocalDateTime lastRemindedAt = reminder == null ? null : reminder.getLastRemindedAt();
        boolean actionable = Set.of("PENDING_CONFIRMATION", "CONFIRMED").contains(appointment.getStatus());
        boolean afterReschedule = reminder != null && reminder.getLastRescheduledAt() != null
                && reminder.getLastRescheduledAt().isAfter(lastRemindedAt);
        boolean reminderDue = actionable && (lastRemindedAt == null || afterReschedule
                || !lastRemindedAt.plusMinutes(reminderGraceMinutes)
                .isAfter(LocalDateTime.now(VIETNAM_ZONE)));
        return new AppointmentResponseDTO(
                appointment.getId(), appointment.getVin(), appointment.getCustomerId(),
                appointment.getServiceAdvisorId(), appointment.getAppointmentDate(),
                appointment.getMileageMilestone(), appointment.getServiceType(), appointment.getRequestMode(),
                appointment.getStatus(),
                appointment.getNote(), appointment.getLicensePlate(), appointment.getAppointmentCode(),
                appointment.getCheckedInAt(), vehicle == null ? null : vehicle.getCustomerName(),
                vehicle == null ? null : vehicle.getCustomerPhone(),
                vehicle == null ? null : vehicle.getBrand() + " " + vehicle.getModel(),
                appointment.getEstimatedDurationMinutes(), items, appointment.getCheckedInAt(),
                appointment.getEarlyMinutes(), appointment.getLateMinutes(), appointment.getPunctualityStatus(),
                noShowGraceMinutes, arrivalToleranceMinutes, lastRemindedAt,
                reminder == null ? null : reminder.getLastRemindedBy(),
                reminder == null ? null : reminder.getLastReminderResult(),
                reminder == null ? 0 : Math.toIntExact(reminder.getReminderCount()), reminderDue,
                appointment.getInspectionPackageCode(), readInspectionSystemCodes(appointment.getInspectionSystemCodes()));
    }

    private List<String> readInspectionSystemCodes(String json) {
        if (json == null || json.isBlank()) return List.of();
        try {
            return objectMapper.readValue(json, new com.fasterxml.jackson.core.type.TypeReference<>() {});
        } catch (com.fasterxml.jackson.core.JsonProcessingException exception) {
            throw new BusinessException(HttpStatus.INTERNAL_SERVER_ERROR,
                    "INSPECTION_SELECTION_INVALID", "Không thể đọc lựa chọn hệ thống kiểm tra.", exception);
        }
    }

    private List<AppointmentItemResponseDTO> itemResponses(UUID appointmentId) {
        return appointmentItemRepository.findByAppointmentIdOrderById(appointmentId).stream()
                .map(this::itemResponse).toList();
    }

    private AppointmentItemResponseDTO itemResponse(AppointmentItem item) {
        return new AppointmentItemResponseDTO(item.getItemType(), item.getItemCode(),
                item.getNameSnapshot(), item.getEstimatedDurationMinutes());
    }

    private void record(Appointment appointment, String eventType, String previousStatus, String newStatus,
                       LocalDateTime previousTime, LocalDateTime newTime,
                       Authentication authentication, String reason) {
        AppointmentHistory history = new AppointmentHistory();
        history.setAppointmentId(appointment.getId());
        history.setEventType(eventType);
        history.setPreviousStatus(previousStatus);
        history.setNewStatus(newStatus);
        history.setPreviousScheduledTime(previousTime);
        history.setNewScheduledTime(newTime);
        history.setActorIdentifier(authentication.getName());
        history.setActorRole(actorRole(authentication));
        history.setReason(reason);
        history.setEarlyMinutes(appointment.getEarlyMinutes());
        history.setLateMinutes(appointment.getLateMinutes());
        history.setPunctualityStatus(appointment.getPunctualityStatus());
        history.setChangedAt(LocalDateTime.now(VIETNAM_ZONE));
        appointmentHistoryRepository.save(history);
    }

    private void require(boolean condition, HttpStatus status, String code, String message) {
        if (!condition) {
            throw business(status, code, message);
        }
    }

    private BusinessException business(HttpStatus status, String code, String message) {
        return new BusinessException(status, code, message);
    }

    private record ResolvedItem(String type, String code, String name, int durationMinutes) {
        AppointmentItemResponseDTO toResponse() {
            return new AppointmentItemResponseDTO(type, code, name, durationMinutes);
        }
    }

    private record ResolvedItems(List<ResolvedItem> items, int durationMinutes, boolean hasPackage) {
    }

    private record AvailabilityCheck(
            String status, String reason, int capacity, int maxOccupied, int durationMinutes) {
    }
}
