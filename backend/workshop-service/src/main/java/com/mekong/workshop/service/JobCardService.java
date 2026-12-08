package com.mekong.workshop.service;

import com.mekong.workshop.entity.Appointment;
import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.ServiceQuotation;
import com.mekong.workshop.entity.JobCardStatusHistory;
import com.mekong.workshop.entity.JobCardChangeLog;
import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.entity.Reception;
import com.mekong.workshop.entity.ServiceRequestItem;
import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.dto.InvoiceDTO;
import com.mekong.workshop.dto.PartsReleaseRequest;
import com.mekong.workshop.dto.PartsIssueItemDTO;
import com.mekong.workshop.dto.PartsIssueRequest;
import com.mekong.workshop.dto.QuotationPart;
import com.mekong.workshop.dto.ServiceProgressEvent;
import com.mekong.workshop.dto.TaskProgressPayload;
import com.mekong.workshop.dto.JobCardIntakeResult;
import com.mekong.workshop.dto.JobCardUpdateRequest;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.repository.AppointmentRepository;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.JobCardStatusHistoryRepository;
import com.mekong.workshop.repository.JobCardChangeLogRepository;
import com.mekong.workshop.repository.QcInspectionRepository;
import com.mekong.workshop.repository.ServiceQuotationRepository;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.ReceptionRepository;
import com.mekong.workshop.repository.ServiceRequestItemRepository;
import com.mekong.workshop.repository.RecallCampaignRepository;
import com.mekong.workshop.repository.RecallCampaignVinRepository;
import com.mekong.workshop.repository.WorkshopPersonnelRepository;
import com.mekong.workshop.entity.WorkshopPersonnel;
import com.mekong.workshop.exception.BusinessException;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.beans.factory.annotation.Autowired;

import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;

@Service
public class JobCardService {
    private static final ZoneId VIETNAM_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private final JobCardRepository jobCardRepository;
    private final AppointmentRepository appointmentRepository;
    private final CustomerVehicleRepository customerVehicleRepository;
    private final QcInspectionRepository qcInspectionRepository;
    private final ServiceQuotationRepository serviceQuotationRepository;
    private final JobCardStatusHistoryRepository statusHistoryRepository;
    private final PartsClient partsClient;
    private final ObjectMapper objectMapper;
    private final SimpMessagingTemplate messagingTemplate;
    private RecallCampaignRepository recallCampaignRepository;
    private RecallCampaignVinRepository recallCampaignVinRepository;
    private JobTaskRepository jobTaskRepository;
    private WorkshopPersonnelRepository workshopPersonnelRepository;
    private ReceptionRepository receptionRepository;
    private ServiceRequestItemRepository serviceRequestItemRepository;
    private JobCardChangeLogRepository changeLogRepository;

    public JobCardService(JobCardRepository jobCardRepository,
                          AppointmentRepository appointmentRepository,
                          CustomerVehicleRepository customerVehicleRepository,
                          QcInspectionRepository qcInspectionRepository,
                          ServiceQuotationRepository serviceQuotationRepository,
                          JobCardStatusHistoryRepository statusHistoryRepository,
                          PartsClient partsClient,
                          ObjectMapper objectMapper,
                          SimpMessagingTemplate messagingTemplate) {
        this.jobCardRepository = jobCardRepository;
        this.appointmentRepository = appointmentRepository;
        this.customerVehicleRepository = customerVehicleRepository;
        this.qcInspectionRepository = qcInspectionRepository;
        this.serviceQuotationRepository = serviceQuotationRepository;
        this.statusHistoryRepository = statusHistoryRepository;
        this.partsClient = partsClient;
        this.objectMapper = objectMapper;
        this.messagingTemplate = messagingTemplate;
    }

    @Autowired
    public void setRecallDependencies(RecallCampaignRepository campaignRepository,
                                       RecallCampaignVinRepository vinRepository,
                                       JobTaskRepository taskRepository) {
        this.recallCampaignRepository = campaignRepository;
        this.recallCampaignVinRepository = vinRepository;
        this.jobTaskRepository = taskRepository;
    }

    @Autowired
    public void setWorkshopPersonnelRepository(WorkshopPersonnelRepository repository) {
        this.workshopPersonnelRepository = repository;
    }

    @Autowired
    public void setReceptionRepository(ReceptionRepository repository) {
        this.receptionRepository = repository;
    }

    @Autowired
    public void setServiceRequestItemRepository(ServiceRequestItemRepository repository) {
        this.serviceRequestItemRepository = repository;
    }

    @Autowired
    public void setChangeLogRepository(JobCardChangeLogRepository repository) {
        this.changeLogRepository = repository;
    }

    @Transactional
    public JobCard create(JobCard jobCard) {
        return create(jobCard, "system");
    }

    @Transactional
    public JobCard create(JobCard jobCard, String changedBy) {
        validateVin(jobCard.getVin());
        customerVehicleRepository.findByVinForUpdate(jobCard.getVin())
                .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND, "VEHICLE_NOT_FOUND",
                        "Không tìm thấy xe trong dữ liệu xưởng."));
        jobCardRepository.findFirstByVinAndStatusNotInOrderByCreatedAtDesc(
                        jobCard.getVin(), List.of("COMPLETED", "CLOSED", "CANCELLED"))
                .ifPresent(existing -> {
                    throw openJobCardExists(existing);
                });
        if (jobCard.getJobCardNumber() == null || jobCard.getJobCardNumber().isBlank()) {
            jobCard.setJobCardNumber("JC-" + LocalDateTime.now(VIETNAM_ZONE).format(DateTimeFormatter.BASIC_ISO_DATE)
                    + "-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase());
        }
        jobCard.setStatus("INTAKE");
        if (jobCard.getServiceType() == null || jobCard.getServiceType().isBlank()) {
            jobCard.setServiceType("GENERAL_REPAIR");
        }
        if (jobCard.getCreatedAt() == null) {
            jobCard.setCreatedAt(LocalDateTime.now(VIETNAM_ZONE));
        }
        if (jobCard.getStartTime() == null) {
            jobCard.setStartTime(LocalDateTime.now(VIETNAM_ZONE));
        }
        if (jobCard.getIntakeImages() == null) {
            jobCard.setIntakeImages("[]");
        }
        JobCard saved = jobCardRepository.save(jobCard);
        recordStatus(saved, saved.getStatus(), changedBy);
        attachActiveRecallTask(saved);
        return saved;
    }

    private void attachActiveRecallTask(JobCard jobCard) {
        if (recallCampaignRepository == null || recallCampaignVinRepository == null || jobTaskRepository == null) return;
        List<UUID> campaignIds = recallCampaignRepository.findByStatus("ACTIVE").stream()
                .map(com.mekong.workshop.entity.RecallCampaignEntity::getId).toList();
        if (campaignIds.isEmpty()) return;
        recallCampaignVinRepository.findByVinAndResolvedFalseAndCampaignIdIn(jobCard.getVin(), campaignIds)
                .stream().findFirst().ifPresent(link -> recallCampaignRepository.findById(link.getCampaignId())
                        .ifPresent(campaign -> {
                            if (jobTaskRepository.existsByJobCardIdAndTaskName(
                                    jobCard.getId(), campaign.getDefaultTaskName())) {
                                return;
                            }
                            JobTask task = new JobTask();
                            task.setJobCardId(jobCard.getId());
                            task.setTaskName(campaign.getDefaultTaskName());
                            task.setTaskType("RECALL");
                            task.setStandardLaborHours(java.math.BigDecimal.ZERO);
                            task.setHourlyRate(java.math.BigDecimal.ZERO);
                            task.setStatus("PENDING");
                            task.setUpdatedAt(OffsetDateTime.now(VIETNAM_ZONE));
                            jobTaskRepository.save(task);
                        }));
    }

    public JobCard createFromAppointment(UUID appointmentId, JobCard jobCard) {
        return createFromAppointment(appointmentId, jobCard, "system");
    }

    @Transactional
    public JobCard createFromAppointment(UUID appointmentId, JobCard jobCard, String changedBy) {
        return createFromAppointmentResult(appointmentId, jobCard, changedBy).jobCard();
    }

    @Transactional
    public JobCardIntakeResult createFromAppointmentResult(
            UUID appointmentId, JobCard jobCard, String changedBy) {
        Appointment appointment = appointmentRepository.findByIdForUpdate(appointmentId)
                .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND, "APPOINTMENT_NOT_FOUND",
                        "Không tìm thấy lịch hẹn."));
        JobCard existing = jobCardRepository.findByAppointmentId(appointmentId).orElse(null);
        if (existing != null) {
            return new JobCardIntakeResult(existing, false);
        }
        if (!"ARRIVED".equals(appointment.getStatus())) {
            throw new BusinessException(HttpStatus.CONFLICT, "APPOINTMENT_INVALID_STATE",
                    "Xe phải được đánh dấu ARRIVED trước khi tạo Job Card từ lịch hẹn.");
        }
        if (jobCard == null) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "JOB_CARD_INVALID_STATE",
                    "Thông tin tiếp nhận xe không hợp lệ.");
        }
        Reception reception = receptionRepository == null ? null
                : receptionRepository.findFirstByAppointmentIdAndStatusNotOrderByCreatedAtDesc(
                        appointmentId, "CANCELLED").orElse(null);
        if (reception != null) {
            jobCard.setReceptionId(reception.getId());
            if (jobCard.getIntakeOdometer() == null) {
                jobCard.setIntakeOdometer(reception.getOdometerAtReception());
            }
            if (jobCard.getFuelLevel() == null) {
                jobCard.setFuelLevel(reception.getFuelLevel());
            }
            jobCard.setInitialSymptoms(appendReceptionNotes(
                    jobCard.getInitialSymptoms(), reception));
        }
        validateFuelLevel(jobCard.getFuelLevel());
        jobCard.setServiceAdvisorId(resolveServiceAdvisorId(changedBy));
        validateForeman(jobCard.getForemanId());
        jobCard.setAppointmentId(appointmentId);
        jobCard.setVin(appointment.getVin());
        jobCard.setCustomerId(appointment.getCustomerId());
        jobCard.setServiceType(toJobCardServiceType(appointment.getServiceType()));
        jobCard.setInitialSymptoms(appendAppointmentNote(
                jobCard.getInitialSymptoms(), appointment.getNote()));
        JobCard saved = create(jobCard, changedBy);
        if (reception != null) {
            createTasksFromReception(saved, reception, appointment.getServiceType(), changedBy);
            recordChange(saved, null, "CREATED_FROM_RECEPTION", "reception_id", null,
                    reception.getId().toString(), "Gắn Reception khi tạo Job Card từ lịch hẹn.", changedBy);
        }
        return new JobCardIntakeResult(saved, true);
    }

    @Transactional
    public JobCardIntakeResult createFromReception(
            UUID receptionId, UUID foremanId, String changedBy) {
        if (receptionRepository == null || serviceRequestItemRepository == null) {
            throw new IllegalStateException("Reception workflow dependencies are not configured");
        }
        Reception reception = receptionRepository.findByIdForUpdate(receptionId)
                .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND, "RECEPTION_NOT_FOUND",
                        "Không tìm thấy phiếu tiếp nhận."));
        if (!"RECEIVED".equals(reception.getStatus())) {
            throw new BusinessException(HttpStatus.CONFLICT, "RECEPTION_NOT_RECEIVED",
                    "Chỉ có thể tạo Job Card từ Reception đã chốt RECEIVED.");
        }
        JobCard existing = jobCardRepository
                .findFirstByReceptionIdAndStatusNotInOrderByCreatedAtDesc(
                        receptionId, List.of("COMPLETED", "CLOSED", "CANCELLED"))
                .orElse(null);
        if (existing != null) {
            throw openJobCardExists(existing);
        }

        CustomerVehicle vehicle = customerVehicleRepository.findByVinForUpdate(reception.getVin())
                .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND, "VEHICLE_NOT_FOUND",
                        "Không tìm thấy xe của phiếu tiếp nhận."));
        JobCard openByVin = jobCardRepository
                .findFirstByVinAndStatusNotInOrderByCreatedAtDesc(
                        reception.getVin(), List.of("COMPLETED", "CLOSED", "CANCELLED"))
                .orElse(null);
        if (openByVin != null) {
            throw openJobCardExists(openByVin);
        }
        List<ServiceRequestItem> requestItems =
                serviceRequestItemRepository.findByReceptionIdOrderByCreatedAtAscIdAsc(receptionId);

        JobCard jobCard = new JobCard();
        jobCard.setReceptionId(reception.getId());
        jobCard.setVin(reception.getVin());
        jobCard.setCustomerId(reception.getCustomerId());
        jobCard.setServiceAdvisorId(resolveReceptionServiceAdvisor(reception, changedBy));
        jobCard.setForemanId(resolveReceptionForeman(foremanId, changedBy));
        jobCard.setIntakeOdometer(reception.getOdometerAtReception());
        jobCard.setFuelLevel(reception.getFuelLevel());
        jobCard.setIntakeImages("[]");
        jobCard.setInitialSymptoms(appendReceptionNotes(null, reception));
        jobCard.setServiceType(resolveReceptionServiceType(reception));

        JobCard saved = create(jobCard, changedBy);
        createTasksFromReception(saved, reception, resolveReceptionServiceType(reception), changedBy, requestItems);
        recordChange(saved, null, "CREATED_FROM_RECEPTION", "reception_id", null,
                reception.getId().toString(), "Tạo Job Card từ Reception RECEIVED.", changedBy);
        return new JobCardIntakeResult(saved, true);
    }

    private UUID resolveReceptionServiceAdvisor(Reception reception, String actor) {
        if (workshopPersonnelRepository == null) {
            throw new BusinessException(HttpStatus.FORBIDDEN, "SERVICE_ADVISOR_REQUIRED",
                    "Không thể xác định Cố vấn dịch vụ.");
        }
        try {
            return resolveServiceAdvisorId(actor);
        } catch (BusinessException actorIsNotAdvisor) {
            try {
                return resolveServiceAdvisorId(reception.getCreatedBy());
            } catch (BusinessException receptionCreatorIsNotAdvisor) {
                throw new BusinessException(HttpStatus.CONFLICT, "SERVICE_ADVISOR_REQUIRED",
                        "Reception chưa được gắn với Cố vấn dịch vụ đang hoạt động.");
            }
        }
    }

    private UUID resolveReceptionForeman(UUID requestedForemanId, String actor) {
        if (workshopPersonnelRepository == null) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "FOREMAN_INVALID",
                    "Không thể xác định Quản đốc đang hoạt động.");
        }
        if (requestedForemanId != null) {
            validateForeman(requestedForemanId);
            return requestedForemanId;
        }
        try {
            UUID actorForemanId = UUID.fromString(actor);
            if (workshopPersonnelRepository
                    .findByIdAndRoleCodeAndActiveTrue(actorForemanId, "FOREMAN_QC").isPresent()) {
                return actorForemanId;
            }
        } catch (IllegalArgumentException ignored) {
            // Login names are resolved through the active personnel fallback below.
        }
        return workshopPersonnelRepository.findFirstByRoleCodeAndActiveTrueOrderByIdAsc("FOREMAN_QC")
                .map(WorkshopPersonnel::getId)
                .orElseThrow(() -> new BusinessException(HttpStatus.CONFLICT, "FOREMAN_REQUIRED",
                        "Cần có Quản đốc FOREMAN_QC đang hoạt động để mở Job Card."));
    }

    private String resolveReceptionServiceType(Reception reception) {
        if (reception.getAppointmentId() == null || appointmentRepository == null) {
            return "GENERAL_REPAIR";
        }
        return appointmentRepository.findById(reception.getAppointmentId())
                .map(Appointment::getServiceType)
                .map(this::toJobCardServiceType)
                .orElse("GENERAL_REPAIR");
    }

    private String appendReceptionNotes(String initialSymptoms, Reception reception) {
        List<String> notes = new java.util.ArrayList<>();
        if (initialSymptoms != null && !initialSymptoms.isBlank()) {
            notes.add(initialSymptoms.trim());
        }
        if (reception.getCheckInNote() != null && !reception.getCheckInNote().isBlank()) {
            notes.add("Ghi chú tiếp nhận: " + reception.getCheckInNote().trim());
        }
        if (reception.getAdditionalDamageNote() != null && !reception.getAdditionalDamageNote().isBlank()) {
            notes.add("Hư hỏng bổ sung: " + reception.getAdditionalDamageNote().trim());
        }
        if (reception.getInteriorNote() != null && !reception.getInteriorNote().isBlank()) {
            notes.add("Ghi chú nội thất: " + reception.getInteriorNote().trim());
        }
        if (reception.getSafetyNote() != null && !reception.getSafetyNote().isBlank()) {
            notes.add("Cảnh báo an toàn: " + reception.getSafetyNote().trim());
        }
        return String.join("\n", notes);
    }

    private void createTasksFromReception(
            JobCard jobCard, Reception reception, String serviceType, String changedBy) {
        createTasksFromReception(jobCard, reception, serviceType, changedBy,
                serviceRequestItemRepository.findByReceptionIdOrderByCreatedAtAscIdAsc(reception.getId()));
    }

    private void createTasksFromReception(
            JobCard jobCard, Reception reception, String serviceType, String changedBy,
            List<ServiceRequestItem> requestItems) {
        boolean hasTask = false;
        for (ServiceRequestItem item : requestItems) {
            if ("CANCELLED".equals(item.getApprovalStatus()) || "REJECTED".equals(item.getApprovalStatus())) {
                continue;
            }
            JobTask task = new JobTask();
            task.setJobCardId(jobCard.getId());
            task.setTaskName(item.getNameSnapshot().substring(0, Math.min(128, item.getNameSnapshot().length())));
            task.setOperationCode("OPERATION".equals(item.getItemType()) ? item.getItemCode() : null);
            task.setStandardLaborHours(java.math.BigDecimal.ZERO);
            task.setHourlyRate(java.math.BigDecimal.ZERO);
            task.setStatus("PENDING");
            task.setTaskType(resolveTaskType(item.getItemType(), serviceType));
            task.setApprovalStatus(resolveTaskApprovalStatus(item.getApprovalStatus()));
            task.setSourceType("RECEPTION_REQUEST");
            task.setSourceRequestItemId(item.getId());
            task.setNotes(item.getDescription() == null ? item.getDiagnosisNote() : item.getDescription());
            task.setUpdatedAt(OffsetDateTime.now(VIETNAM_ZONE));
            JobTask savedTask = jobTaskRepository.save(task);
            recordChange(jobCard, savedTask, "TASK_CREATED", "source_request_item_id", null,
                    item.getId().toString(), "Tạo task từ hạng mục Reception.", changedBy);
            hasTask = true;
        }
        if (!hasTask && reception.getCheckInNote() != null
                && (reception.getCheckInNote().toUpperCase(java.util.Locale.ROOT).contains("[CHỈ KIỂM TRA]")
                        || reception.getCheckInNote().toUpperCase(java.util.Locale.ROOT).contains("INSPECTION"))) {
            JobTask task = new JobTask();
            task.setJobCardId(jobCard.getId());
            task.setTaskName("Kiểm tra, chẩn đoán theo yêu cầu khách hàng");
            task.setStandardLaborHours(java.math.BigDecimal.ZERO);
            task.setHourlyRate(java.math.BigDecimal.ZERO);
            task.setTaskType("DIAGNOSIS");
            task.setApprovalStatus("NOT_REQUIRED");
            task.setSourceType("RECEPTION_REQUEST");
            task.setNotes(reception.getCheckInNote());
            task.setUpdatedAt(OffsetDateTime.now(VIETNAM_ZONE));
            JobTask savedTask = jobTaskRepository.save(task);
            recordChange(jobCard, savedTask, "TASK_CREATED", "task_type", null, "DIAGNOSIS",
                    "Tạo task kiểm tra theo yêu cầu khách hàng.", changedBy);
        }
    }

    private String resolveTaskType(String itemType, String serviceType) {
        if ("RECALL".equals(serviceType) || "RECALL_SERVICE".equals(serviceType)) {
            return "RECALL";
        }
        return switch (itemType) {
            case "MAINTENANCE_PACKAGE", "OPERATION" -> "MAINTENANCE";
            case "DIAGNOSTIC" -> "DIAGNOSIS";
            default -> "REPAIR";
        };
    }

    private String resolveTaskApprovalStatus(String status) {
        if ("ACCEPTED".equals(status) || "APPROVED".equals(status)) {
            return "APPROVED";
        }
        if ("PENDING_APPROVAL".equals(status)) {
            return "PENDING_APPROVAL";
        }
        return "NOT_REQUIRED";
    }

    private void recordChange(
            JobCard jobCard, JobTask task, String action, String field,
            String oldValue, String newValue, String reason, String changedBy) {
        if (changeLogRepository == null) {
            return;
        }
        JobCardChangeLog change = new JobCardChangeLog();
        change.setJobCardId(jobCard.getId());
        change.setJobTaskId(task == null ? null : task.getId());
        change.setActionType(action);
        change.setFieldName(field);
        change.setOldValue(oldValue);
        change.setNewValue(newValue);
        change.setReason(reason);
        change.setChangedBy(changedBy == null || changedBy.isBlank() ? "system" : changedBy);
        change.setChangedAt(OffsetDateTime.now(VIETNAM_ZONE));
        changeLogRepository.save(change);
    }

    private BusinessException openJobCardExists(JobCard existing) {
        java.util.Map<String, Object> details = new java.util.LinkedHashMap<>();
        details.put("jobCardId", existing.getId());
        details.put("jobCardNumber", existing.getJobCardNumber());
        details.put("receptionId", existing.getReceptionId());
        details.put("vin", existing.getVin());
        details.put("status", existing.getStatus());
        return new BusinessException(HttpStatus.CONFLICT, "OPEN_JOB_CARD_EXISTS",
                "Xe đã có Job Card đang mở.", details);
    }

    private String appendAppointmentNote(String initialSymptoms, String appointmentNote) {
        String bookingNote = appointmentNote == null ? null : appointmentNote.trim();
        if (bookingNote == null || bookingNote.isEmpty()) {
            return initialSymptoms;
        }
        if (initialSymptoms == null || initialSymptoms.isBlank()) {
            return bookingNote;
        }
        if (initialSymptoms.contains(bookingNote)) {
            return initialSymptoms;
        }
        return initialSymptoms + "\nYêu cầu khách khi đặt lịch: " + bookingNote;
    }

    private String toJobCardServiceType(String appointmentServiceType) {
        if ("RECALL".equals(appointmentServiceType)) {
            return "RECALL_SERVICE";
        }
        return appointmentServiceType;
    }

    private void validateFuelLevel(String fuelLevel) {
        if (!List.of("FULL", "THREE_QUARTER", "HALF", "QUARTER", "EMPTY").contains(fuelLevel)) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "INVALID_FUEL_LEVEL",
                    "Mức nhiên liệu phải là FULL, THREE_QUARTER, HALF, QUARTER hoặc EMPTY.");
        }
    }

    private UUID resolveServiceAdvisorId(String principalName) {
        if (workshopPersonnelRepository == null || principalName == null || principalName.isBlank()) {
            throw new BusinessException(HttpStatus.FORBIDDEN, "SERVICE_ADVISOR_REQUIRED",
                    "Không thể xác định cố vấn dịch vụ đang đăng nhập.");
        }
        String identity = "advisor".equalsIgnoreCase(principalName) ? "service.advisor" : principalName;
        try {
            UUID userId = UUID.fromString(identity);
            return workshopPersonnelRepository.findByIdAndRoleCodeAndActiveTrue(userId, "SERVICE_ADVISOR")
                    .map(WorkshopPersonnel::getId)
                    .orElseThrow(() -> new BusinessException(HttpStatus.FORBIDDEN, "SERVICE_ADVISOR_REQUIRED",
                            "Tài khoản không phải cố vấn dịch vụ đang hoạt động."));
        } catch (IllegalArgumentException notUuid) {
            return workshopPersonnelRepository
                    .findByLoginUsernameAndRoleCodeAndActiveTrue(identity, "SERVICE_ADVISOR")
                    .map(WorkshopPersonnel::getId)
                    .orElseThrow(() -> new BusinessException(HttpStatus.FORBIDDEN, "SERVICE_ADVISOR_REQUIRED",
                            "Tài khoản không phải cố vấn dịch vụ đang hoạt động."));
        }
    }

    private void validateForeman(UUID foremanId) {
        if (foremanId == null || workshopPersonnelRepository == null
                || workshopPersonnelRepository.findByIdAndRoleCodeAndActiveTrue(foremanId, "FOREMAN_QC").isEmpty()) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "FOREMAN_INVALID",
                    "Quản đốc phải là nhân sự FOREMAN_QC đang hoạt động.");
        }
    }

    public List<JobCard> getAll() {
        return jobCardRepository.findAll();
    }

    public List<JobCard> getByVin(String vin) {
        return jobCardRepository.findByVin(vin);
    }

    public List<JobCard> getByStatus(String status) {
        return jobCardRepository.findByStatus(status);
    }

    public List<JobCard> getByCustomerId(UUID customerId) {
        return jobCardRepository.findByCustomerId(customerId);
    }

    public List<JobCard> getByCustomerIdAndVin(UUID customerId, String vin) {
        return jobCardRepository.findByCustomerIdAndVin(customerId, vin);
    }

    public JobCard get(UUID id) {
        return jobCardRepository.findById(id)
                .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND, "JOB_CARD_NOT_FOUND",
                        "Không tìm thấy phiếu sửa chữa."));
    }

    public JobCard get(UUID id, UUID customerId) {
        JobCard jobCard = get(id);
        if (customerId == null || !customerId.equals(jobCard.getCustomerId())) {
            throw new BusinessException(HttpStatus.NOT_FOUND, "JOB_CARD_NOT_FOUND",
                    "Không tìm thấy phiếu sửa chữa.");
        }
        return jobCard;
    }

    @Transactional
    public JobCard updateDetails(UUID id, JobCardUpdateRequest request, String changedBy) {
        JobCard jobCard = jobCardRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND, "JOB_CARD_NOT_FOUND",
                        "Không tìm thấy phiếu sửa chữa."));
        if (request == null) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "JOB_CARD_UPDATE_EMPTY",
                    "Thông tin cập nhật Job Card là bắt buộc.");
        }
        if (List.of("COMPLETED", "CLOSED", "CANCELLED", "PAYMENT_PENDING").contains(jobCard.getStatus())) {
            throw new BusinessException(HttpStatus.CONFLICT, "JOB_CARD_INVALID_STATE",
                    "Không thể cập nhật Job Card đã kết thúc hoặc đang chờ thanh toán.");
        }
        if (request.foremanId() == null && request.intakeOdometer() == null
                && request.fuelLevel() == null && request.initialSymptoms() == null) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "JOB_CARD_UPDATE_EMPTY",
                    "Cần truyền ít nhất một trường cần bổ sung.");
        }
        if (request.foremanId() != null) {
            validateForeman(request.foremanId());
            updateJobCardField(jobCard, "foreman_id", jobCard.getForemanId(),
                    request.foremanId(), changedBy);
            jobCard.setForemanId(request.foremanId());
        }
        if (request.intakeOdometer() != null) {
            if (request.intakeOdometer() < 0) {
                throw new BusinessException(HttpStatus.BAD_REQUEST, "JOB_CARD_ODOMETER_INVALID",
                        "Số km tiếp nhận không được âm.");
            }
            updateJobCardField(jobCard, "intake_odometer", jobCard.getIntakeOdometer(),
                    request.intakeOdometer(), changedBy);
            jobCard.setIntakeOdometer(request.intakeOdometer());
        }
        if (request.fuelLevel() != null) {
            String fuelLevel = request.fuelLevel().trim().toUpperCase(java.util.Locale.ROOT);
            if (!List.of("FULL", "THREE_QUARTER", "HALF", "QUARTER", "EMPTY").contains(fuelLevel)) {
                throw new BusinessException(HttpStatus.BAD_REQUEST, "JOB_CARD_FUEL_LEVEL_INVALID",
                        "Mức nhiên liệu không hợp lệ.");
            }
            updateJobCardField(jobCard, "fuel_level", jobCard.getFuelLevel(), fuelLevel, changedBy);
            jobCard.setFuelLevel(fuelLevel);
        }
        if (request.initialSymptoms() != null) {
            if (request.initialSymptoms().isBlank()) {
                throw new BusinessException(HttpStatus.BAD_REQUEST, "JOB_CARD_SYMPTOMS_REQUIRED",
                        "Mô tả tình trạng xe không được để trống.");
            }
            String symptoms = request.initialSymptoms().trim();
            updateJobCardField(jobCard, "initial_symptoms", jobCard.getInitialSymptoms(),
                    symptoms, changedBy);
            jobCard.setInitialSymptoms(symptoms);
        }
        return jobCardRepository.save(jobCard);
    }

    @Transactional(readOnly = true)
    public List<JobCardChangeLog> getChangeLogs(UUID id, UUID customerId) {
        if (customerId == null) {
            get(id);
        } else {
            get(id, customerId);
        }
        return changeLogRepository.findByJobCardIdOrderByChangedAtAscIdAsc(id);
    }

    private void updateJobCardField(JobCard jobCard, String field, Object oldValue,
                                    Object newValue, String changedBy) {
        if (java.util.Objects.equals(oldValue, newValue)) {
            return;
        }
        recordChange(jobCard, null, "RO_UPDATED", field,
                oldValue == null ? null : oldValue.toString(),
                newValue == null ? null : newValue.toString(),
                "Bổ sung thông tin phiếu sửa chữa.", changedBy);
    }

    public JobCard updateStatus(UUID id, String status) {
        return updateStatus(id, status, "system");
    }

    @Transactional
    public JobCard updateStatus(UUID id, String status, String changedBy) {
        JobCard jobCard = get(id);
        if (status == null || status.isBlank()) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "JOB_CARD_INVALID_STATE",
                    "Trạng thái phiếu sửa chữa là bắt buộc.");
        }
        String normalizedStatus = status.toUpperCase(java.util.Locale.ROOT);
        if (!List.of("INTAKE", "QUOTED", "CUSTOMER_APPROVED", "IN_PROGRESS", "QC_PENDING",
                "QC_PASSED", "PAYMENT_PENDING", "COMPLETED", "CLOSED", "CANCELLED").contains(normalizedStatus)) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "JOB_CARD_INVALID_STATE",
                    "Trạng thái phiếu sửa chữa không hợp lệ.");
        }
        validateTransition(jobCard.getStatus(), normalizedStatus);
        if ("COMPLETED".equals(normalizedStatus)) {
            throw new BusinessException(HttpStatus.CONFLICT, "PAYMENT_NOT_CONFIRMED",
                    "Chỉ có thể hoàn tất phiếu sau khi xác nhận thanh toán và bàn giao.");
        }
        if (List.of("QC_PASSED", "PAYMENT_PENDING", "COMPLETED").contains(normalizedStatus)) {
            List<com.mekong.workshop.entity.QcInspection> inspections =
                    qcInspectionRepository.findByJobCardIdOrderByInspectedAtDescIdDesc(id);
            if (inspections.isEmpty() || !"PASSED".equals(inspections.get(0).getResult())) {
                throw new BusinessException(HttpStatus.CONFLICT, "QC_NOT_PASSED",
                        "Phiếu sửa chữa chỉ được chuyển tiếp khi lần kiểm tra QC mới nhất đã đạt.");
            }
        }
        if ("QC_PENDING".equals(normalizedStatus)) {
            List<JobTask> tasks = jobTaskRepository.findByJobCardId(id);
            if (tasks.isEmpty() || tasks.stream().anyMatch(task -> !"FINISHED".equals(task.getStatus()))) {
                throw new BusinessException(HttpStatus.CONFLICT, "JOB_CARD_INVALID_STATE",
                        "Không thể chuyển sang QC_PENDING khi còn hạng mục chưa hoàn thành.");
            }
        }
        String oldStatus = jobCard.getStatus();
        jobCard.setStatus(normalizedStatus);
        if ("IN_PROGRESS".equals(normalizedStatus) && jobCard.getStartTime() == null) {
            jobCard.setStartTime(LocalDateTime.now(VIETNAM_ZONE));
        }
        if ("COMPLETED".equals(normalizedStatus) || "CLOSED".equals(normalizedStatus)) {
            jobCard.setEndTime(LocalDateTime.now(VIETNAM_ZONE));
        }
        JobCard saved = jobCardRepository.save(jobCard);
        if (!normalizedStatus.equals(oldStatus)) {
            recordStatus(saved, normalizedStatus, changedBy);
        }
        if ("IN_PROGRESS".equals(normalizedStatus)) {
            issueApprovedPartsBestEffort(saved);
        }
        if (!normalizedStatus.equals(oldStatus)
                && List.of("QC_PENDING", "QC_PASSED").contains(normalizedStatus)) {
            publishQcStatusEvent(saved, changedBy, normalizedStatus);
        }
        return saved;
    }

    private void publishQcStatusEvent(JobCard jobCard, String changedBy, String status) {
        JobTask task = jobTaskRepository.findByJobCardId(jobCard.getId()).stream().findFirst().orElse(null);
        if (task == null) {
            return;
        }
        ServiceProgressEvent event = new ServiceProgressEvent("TASK_STATUS_UPDATED",
                TaskProgressPayload.from(task),
                changedBy == null || changedBy.isBlank() ? "system" : changedBy,
                java.time.OffsetDateTime.now(VIETNAM_ZONE).toString(), status);
        ServiceProgressEvents.publishAfterCommit(messagingTemplate, event);
    }

    private void issueApprovedPartsBestEffort(JobCard jobCard) {
        ServiceQuotation quotation = serviceQuotationRepository
                .findByJobCardIdAndStatus(jobCard.getId(), "APPROVED").stream()
                .max(Comparator.comparing(ServiceQuotation::getQuotationVersion,
                        Comparator.nullsFirst(Comparator.naturalOrder())))
                .orElse(null);
        if (quotation == null || !hasReservedPartItems(quotation)) {
            return;
        }
        try {
            List<QuotationPart> parts = objectMapper.readValue(quotation.getPartsItems(),
                    objectMapper.getTypeFactory().constructCollectionType(List.class, QuotationPart.class));
            List<PartsIssueItemDTO> items = parts.stream()
                    .map(part -> new PartsIssueItemDTO(part.getPartNumber(), part.getQuantity()))
                    .toList();
            UUID requestId = UUID.nameUUIDFromBytes(
                    (jobCard.getId() + ":" + quotation.getId() + ":" + quotation.getQuotationVersion())
                            .getBytes(java.nio.charset.StandardCharsets.UTF_8));
            partsClient.issueParts(jobCard.getId(), new PartsIssueRequest(requestId, quotation.getId(),
                    quotation.getQuotationVersion(), items, "Xuất vật tư cho job card", null));
        } catch (org.springframework.web.server.ResponseStatusException exception) {
            if (exception.getStatusCode().value() == HttpStatus.SERVICE_UNAVAILABLE.value()) {
                org.slf4j.LoggerFactory.getLogger(JobCardService.class)
                        .warn("Parts issue unavailable for job card {}", jobCard.getId(), exception);
                return;
            }
            throw exception;
        } catch (Exception exception) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "QUOTATION_PARTS_INVALID",
                    "Danh sách phụ tùng trong báo giá đã duyệt không hợp lệ.", exception);
        }
    }

    @Transactional
    public JobCard cancel(UUID id, String reason, String changedBy) {
        JobCard jobCard = jobCardRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND, "JOB_CARD_NOT_FOUND",
                        "Không tìm thấy phiếu sửa chữa."));
        if (List.of("COMPLETED", "CLOSED", "CANCELLED", "PAYMENT_PENDING").contains(jobCard.getStatus())) {
            throw new BusinessException(HttpStatus.CONFLICT, "JOB_CARD_INVALID_STATE",
                    "Không thể hủy phiếu sửa chữa ở trạng thái hiện tại.");
        }
        List<JobTask> tasks = jobTaskRepository.findByJobCardIdForUpdate(id);
        if (tasks.stream().anyMatch(task -> "FINISHED".equals(task.getStatus()))) {
            throw new BusinessException(HttpStatus.CONFLICT, "JOB_CARD_HAS_FINISHED_TASKS",
                    "Không thể hủy Job Card đã có hạng mục hoàn thành.");
        }
        List<ServiceQuotation> quotations = serviceQuotationRepository.findByJobCardIdForUpdate(id);
        for (ServiceQuotation quotation : quotations) {
            if (quotation.getPartsReservedAt() != null && hasReservedPartItems(quotation)) {
                partsClient.releaseParts(id, new PartsReleaseRequest(
                        quotation.getId(),
                        quotation.getQuotationVersion(),
                        "JOB_CARD_CANCELLED",
                        reason == null || reason.isBlank() ? "Job card cancelled" : reason.trim()));
                quotation.setPartsReservedAt(null);
            }
            if (quotation.isCurrent()) {
                quotation.setCurrent(false);
            }
        }
        if (!quotations.isEmpty()) {
            serviceQuotationRepository.saveAll(quotations);
        }
        for (JobTask task : tasks) {
            if ("CANCELLED".equals(task.getStatus())) {
                continue;
            }
            String oldStatus = task.getStatus();
            UUID oldTechnicianId = task.getTechnicianId();
            Short oldBayId = task.getBayId();
            task.setStatus("CANCELLED");
            task.setTechnicianId(null);
            task.setBayId(null);
            task.setUpdatedAt(OffsetDateTime.now(VIETNAM_ZONE));
            jobTaskRepository.save(task);
            recordChange(jobCard, task, "TASK_CANCELLED", "status", oldStatus, "CANCELLED",
                    "Hủy Job Card: " + (reason == null ? "" : reason.trim()), changedBy);
            if (oldTechnicianId != null) {
                recordChange(jobCard, task, "TASK_RESOURCE_RELEASED", "technician_id",
                        oldTechnicianId.toString(), null, "Giải phóng KTV do hủy Job Card.", changedBy);
            }
            if (oldBayId != null) {
                recordChange(jobCard, task, "TASK_RESOURCE_RELEASED", "bay_id",
                        oldBayId.toString(), null, "Giải phóng khoang do hủy Job Card.", changedBy);
            }
        }
        String oldStatus = jobCard.getStatus();
        jobCard.setStatus("CANCELLED");
        jobCard.setCancelledReason(reason == null || reason.isBlank()
                ? "Cancelled by workshop staff" : reason.trim());
        jobCard.setEndTime(LocalDateTime.now(VIETNAM_ZONE));
        JobCard saved = jobCardRepository.save(jobCard);
        recordStatus(saved, "CANCELLED", changedBy);
        recordChange(saved, null, "RO_CANCELLED", "status", oldStatus, "CANCELLED",
                reason == null || reason.isBlank() ? "Hủy Job Card." : reason.trim(), changedBy);
        return saved;
    }

    private boolean hasReservedPartItems(ServiceQuotation quotation) {
        String partsItems = quotation.getPartsItems();
        return partsItems != null && !partsItems.isBlank() && !"[]".equals(partsItems.trim());
    }

    @Transactional
    public JobCard handover(UUID id, String changedBy) {
        JobCard jobCard = get(id);
        if (!"PAYMENT_PENDING".equals(jobCard.getStatus())) {
            throw new BusinessException(HttpStatus.CONFLICT, "PAYMENT_NOT_CONFIRMED",
                    "Chỉ có thể bàn giao xe sau khi phiếu ở trạng thái chờ thanh toán.");
        }
        jobCard.setStatus("COMPLETED");
        jobCard.setEndTime(LocalDateTime.now(VIETNAM_ZONE));
        JobCard saved = jobCardRepository.save(jobCard);
        recordStatus(saved, "COMPLETED", changedBy);
        return saved;
    }

    @Transactional
    public InvoiceDTO checkout(UUID id) {
        return checkout(id, "system");
    }

    @Transactional
    public InvoiceDTO checkout(UUID id, String changedBy) {
        JobCard jobCard = get(id);
        ServiceQuotation approvedQuotation = serviceQuotationRepository
                .findByJobCardIdAndStatus(id, "APPROVED").stream()
                .max(Comparator.comparing(
                        ServiceQuotation::getCustomerApprovedAt,
                        Comparator.nullsFirst(Comparator.naturalOrder())))
                .orElseThrow(() -> new BusinessException(HttpStatus.BAD_REQUEST, "QUOTATION_NOT_APPROVED",
                        "Cần có báo giá được khách hàng duyệt trước khi thanh toán."));

        if ("PAYMENT_PENDING".equals(jobCard.getStatus()) || "COMPLETED".equals(jobCard.getStatus())) {
            return createInvoiceDto(jobCard, approvedQuotation);
        }

        List<com.mekong.workshop.entity.QcInspection> inspections =
                qcInspectionRepository.findByJobCardIdOrderByInspectedAtDescIdDesc(id);
        if (inspections.isEmpty() || !"PASSED".equals(inspections.get(0).getResult())) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "QC_NOT_PASSED",
                    "Cần có kết quả QC mới nhất đạt trước khi thanh toán.");
        }

        if (!"QC_PASSED".equals(jobCard.getStatus())) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "QC_NOT_PASSED",
                    "Phiếu sửa chữa phải đạt QC trước khi thanh toán.");
        }

        jobCard.setStatus("PAYMENT_PENDING");
        JobCard saved = jobCardRepository.save(jobCard);
        recordStatus(saved, "PAYMENT_PENDING", changedBy);
        return createInvoiceDto(jobCard, approvedQuotation);
    }

    private InvoiceDTO createInvoiceDto(JobCard jobCard, ServiceQuotation quotation) {
        return new InvoiceDTO(
                "SRV-" + jobCard.getJobCardNumber(),
                jobCard.getId(),
                quotation.getId(),
                jobCard.getCustomerId(),
                quotation.getTotalLaborCost().add(quotation.getTotalPartsCost()),
                quotation.getTaxAmount(),
                quotation.getGrandTotal());
    }

    public JobCard assignPersonnel(UUID id, UUID serviceAdvisorId, UUID foremanId) {
        JobCard jobCard = get(id);
        if (serviceAdvisorId != null) {
            jobCard.setServiceAdvisorId(serviceAdvisorId);
        }
        if (foremanId != null) {
            jobCard.setForemanId(foremanId);
        }
        return jobCardRepository.save(jobCard);
    }

    private void validateTransition(String current, String next) {
        java.util.Map<String, List<String>> allowed = java.util.Map.of(
                "INTAKE", List.of("QUOTED"),
                "QUOTED", List.of("CUSTOMER_APPROVED"),
                "CUSTOMER_APPROVED", List.of("IN_PROGRESS"),
                "IN_PROGRESS", List.of("QC_PENDING"),
                "QC_PENDING", List.of("QC_PASSED"),
                "QC_PASSED", List.of("PAYMENT_PENDING"),
                "PAYMENT_PENDING", List.of("COMPLETED"),
                "COMPLETED", List.of("CLOSED"));
        if (!allowed.getOrDefault(current, List.of()).contains(next) && !current.equals(next)) {
            throw new BusinessException(HttpStatus.CONFLICT, "JOB_CARD_INVALID_STATE",
                    "Không thể chuyển trạng thái phiếu sửa chữa theo luồng yêu cầu.");
        }
    }

    private void validateVin(String vin) {
        if (vin == null || vin.isBlank()) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "VIN_REQUIRED", "Vui lòng cung cấp số VIN.");
        }
        if (!vin.matches("[A-HJ-NPR-Z0-9]{17}")) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "INVALID_VIN_FORMAT",
                    "VIN phải gồm đúng 17 ký tự hợp lệ.");
        }
        if (!customerVehicleRepository.existsById(vin)) {
            throw new BusinessException(HttpStatus.NOT_FOUND, "VEHICLE_NOT_FOUND",
                    "Không tìm thấy xe trong dữ liệu xưởng.");
        }
    }

    private void recordStatus(JobCard jobCard, String status, String changedBy) {
        JobCardStatusHistory history = new JobCardStatusHistory();
        history.setJobCardId(jobCard.getId());
        history.setStatus(status);
        history.setChangedAt(LocalDateTime.now(VIETNAM_ZONE));
        history.setChangedBy(changedBy == null || changedBy.isBlank() ? "system" : changedBy);
        statusHistoryRepository.save(history);
    }
}
