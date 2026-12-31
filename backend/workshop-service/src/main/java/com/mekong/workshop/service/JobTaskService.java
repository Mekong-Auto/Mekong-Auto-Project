package com.mekong.workshop.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.dto.PartsBackorderResponse;
import com.mekong.workshop.dto.PartsJobCardItemResponse;
import com.mekong.workshop.dto.PartsReleaseRequest;
import com.mekong.workshop.dto.PartsReservationItemDTO;
import com.mekong.workshop.dto.PartsReservationRequest;
import com.mekong.workshop.dto.QuotationPart;
import com.mekong.workshop.dto.ServiceProgressEvent;
import com.mekong.workshop.dto.TaskProgressPayload;
import com.mekong.workshop.dto.JobTaskApprovalRequest;
import com.mekong.workshop.dto.JobTaskCreateRequest;
import com.mekong.workshop.dto.TechnicianTaskListResponse;
import com.mekong.workshop.dto.JobTaskUpdateRequest;
import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.JobCardChangeLog;
import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.config.WorkshopCustomerIdentity;
import com.mekong.workshop.entity.WorkshopPersonnel;
import com.mekong.workshop.util.WorkshopPersonnelIdentity;
import com.mekong.workshop.util.JobCardQuotationPolicy;
import com.mekong.workshop.util.QuotationLineEligibility;
import com.mekong.workshop.repository.JobCardChangeLogRepository;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.repository.JobCardStatusHistoryRepository;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.PreDeliveryAccessoryItemRepository;
import com.mekong.workshop.repository.PreDeliveryAccessoryRequestRepository;
import com.mekong.workshop.repository.ServiceBayRepository;
import com.mekong.workshop.repository.ServiceQuotationRepository;
import com.mekong.workshop.repository.ServiceRequestItemRepository;
import com.mekong.workshop.repository.WorkshopPersonnelRepository;
import com.mekong.workshop.repository.ServiceOperationRepository;
import com.mekong.workshop.repository.WarrantyClaimRepository;
import com.mekong.workshop.entity.ServiceQuotation;
import com.mekong.workshop.entity.ServiceOperation;
import com.mekong.workshop.entity.JobCardStatusHistory;
import org.springframework.http.HttpStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.LinkedHashSet;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
public class JobTaskService {

    private static final List<String> LIST_ACTIVE_STATUSES =
            List.of("PENDING", "DISPATCHED", "IN_PROGRESS", "PAUSED");
    private static final List<String> TECHNICIAN_VISIBLE_STATUSES =
            List.of("DISPATCHED", "IN_PROGRESS", "PAUSED");
    private static final List<String> TECHNICIAN_VISIBLE_STATUSES_WITH_HISTORY =
            List.of("DISPATCHED", "IN_PROGRESS", "PAUSED", "FINISHED");
    private static final int LIST_RECENT_DAYS = 30;
    private static final ZoneId VIETNAM_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final String ROLE_TECHNICIAN = "ROLE_TECHNICIAN";
    private static final List<String> TASK_MANAGEMENT_ROLES =
            List.of("ROLE_SERVICE_ADVISOR", "ROLE_FOREMAN_QC", "ROLE_MANAGER",
                    "ROLE_GM", "ROLE_ADMIN", "ROLE_SERVICE_MANAGER",
                    "ROLE_SYSTEM_ADMIN", "ROLE_GENERAL_MANAGER");
    private static final List<String> RESOURCE_OCCUPYING_STATUSES =
            List.of("DISPATCHED", "IN_PROGRESS", "PAUSED");
    private static final Set<String> EDITABLE_JOB_CARD_STATUSES =
            Set.of("INTAKE", "INSPECTING", "CUSTOMER_APPROVED", "IN_PROGRESS", "WAITING_PARTS");
    private static final Set<String> TASK_TYPES = Set.of("MAINTENANCE", "REPAIR", "DIAGNOSIS", "RECALL");
    private static final Set<String> APPROVAL_STATUSES =
            Set.of("NOT_REQUIRED", "PENDING_APPROVAL", "APPROVED", "REJECTED");
    private static final Set<String> SOURCE_TYPES =
            Set.of("RECEPTION_REQUEST", "DIAGNOSIS_FINDING", "ADVISOR_ADDED", "INSPECTION_PACKAGE");
    private static final Set<String> APPROVAL_ORIGINS =
            Set.of("IN_PACKAGE", "RECEPTION_ADDON", "INSPECTION_FINDING", "EXTRA_WORK");
    private static final Map<String, List<String>> ALLOWED_TRANSITIONS = Map.of(
            "PENDING", List.of("DISPATCHED", "IN_PROGRESS"),
            "DISPATCHED", List.of("IN_PROGRESS"),
            "IN_PROGRESS", List.of("PAUSED", "FINISHED"),
            "PAUSED", List.of("IN_PROGRESS", "FINISHED"),
            "FINISHED", List.of());

    private final JobTaskRepository jobTaskRepository;
    private final JobCardRepository jobCardRepository;
    private final CustomerVehicleRepository customerVehicleRepository;
    private final JobCardChangeLogRepository changeLogRepository;
    private final ServiceQuotationRepository quotationRepository;
    private final ServiceBayRepository serviceBayRepository;
    private final WorkshopPersonnelRepository personnelRepository;
    private final ServiceOperationRepository operationRepository;
    private final SimpMessagingTemplate messagingTemplate;
    private JobCardService jobCardService;
    private IdentityCustomerClient identityCustomerClient;
    private JobCardStatusHistoryRepository statusHistoryRepository;
    private WarrantyClaimRepository warrantyClaimRepository;
    private PartsClient partsClient;
    private ObjectMapper objectMapper;
    private ServiceRequestItemRepository serviceRequestItemRepository;
    private PreDeliveryAccessoryItemRepository preDeliveryAccessoryItemRepository;
    private PreDeliveryAccessoryRequestRepository preDeliveryAccessoryRequestRepository;

    public JobTaskService(JobTaskRepository jobTaskRepository,
                          JobCardRepository jobCardRepository,
                          CustomerVehicleRepository customerVehicleRepository,
                          JobCardChangeLogRepository changeLogRepository,
                          ServiceQuotationRepository quotationRepository,
                          ServiceBayRepository serviceBayRepository,
                          WorkshopPersonnelRepository personnelRepository,
                          ServiceOperationRepository operationRepository,
                          SimpMessagingTemplate messagingTemplate) {
        this.jobTaskRepository = jobTaskRepository;
        this.jobCardRepository = jobCardRepository;
        this.customerVehicleRepository = customerVehicleRepository;
        this.changeLogRepository = changeLogRepository;
        this.quotationRepository = quotationRepository;
        this.serviceBayRepository = serviceBayRepository;
        this.personnelRepository = personnelRepository;
        this.operationRepository = operationRepository;
        this.messagingTemplate = messagingTemplate;
    }
    @org.springframework.beans.factory.annotation.Autowired
    public void setIdentityCustomerClient(IdentityCustomerClient client) {
        this.identityCustomerClient = client;
    }

    @org.springframework.beans.factory.annotation.Autowired
    public void setJobCardService(JobCardService service) {
        this.jobCardService = service;
    }

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    public void setPartsClient(PartsClient partsClient) {
        this.partsClient = partsClient;
    }

    @org.springframework.beans.factory.annotation.Autowired
    public void setObjectMapper(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper == null ? new ObjectMapper() : objectMapper;
    }

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    public void setServiceRequestItemRepository(ServiceRequestItemRepository serviceRequestItemRepository) {
        this.serviceRequestItemRepository = serviceRequestItemRepository;
    }

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    public void setPreDeliveryAccessoryItemRepository(
            PreDeliveryAccessoryItemRepository preDeliveryAccessoryItemRepository) {
        this.preDeliveryAccessoryItemRepository = preDeliveryAccessoryItemRepository;
    }

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    public void setPreDeliveryAccessoryRequestRepository(
            PreDeliveryAccessoryRequestRepository preDeliveryAccessoryRequestRepository) {
        this.preDeliveryAccessoryRequestRepository = preDeliveryAccessoryRequestRepository;
    }

    private String normalizeBillingParty(String billingParty) {
        String normalized = billingParty == null || billingParty.isBlank()
                ? "CUSTOMER" : billingParty.trim().toUpperCase(Locale.ROOT);
        if (!Set.of("CUSTOMER", "WARRANTY", "RECALL").contains(normalized)) {
            throw business(HttpStatus.BAD_REQUEST, "BILLING_PARTY_INVALID",
                    "billingParty chỉ được là CUSTOMER, WARRANTY hoặc RECALL.");
        }
        return normalized;
    }

    private void validatePolicyTask(JobCard card, JobTask task) {
        validatePolicyBillingParty(card, task.getBillingParty());
        if (!"CUSTOMER".equals(task.getBillingParty())) {
            task.setHourlyRate(BigDecimal.ZERO);
            task.setApprovalStatus("NOT_REQUIRED");
        }
    }

    private void validateSourceItemNamespaces(
            JobCard card, UUID sourceRequestItemId, UUID sourceSalesItemId) {
        if (sourceRequestItemId != null && sourceSalesItemId != null) {
            throw business(HttpStatus.BAD_REQUEST, "TASK_SOURCE_NAMESPACE_CONFLICT",
                    "Không được gán đồng thời sourceRequestItemId (tiếp nhận xưởng) và sourceSalesItemId (phụ kiện giao xe Sales) trên cùng một hạng mục.");
        }
        if (sourceRequestItemId != null) {
            if (preDeliveryAccessoryItemRepository != null
                    && preDeliveryAccessoryItemRepository.existsBySalesItemId(sourceRequestItemId)) {
                throw business(HttpStatus.BAD_REQUEST, "INVALID_SOURCE_REQUEST_ITEM_NAMESPACE",
                        "ID này là salesItemId của phụ kiện giao xe Sales; vui lòng truyền vào trường sourceSalesItemId thay vì sourceRequestItemId.");
            }
            if (serviceRequestItemRepository != null
                    && !serviceRequestItemRepository.existsById(sourceRequestItemId)) {
                throw business(HttpStatus.BAD_REQUEST, "SOURCE_REQUEST_ITEM_NOT_FOUND",
                        "sourceRequestItemId không tồn tại trong service_request_items; nếu liên kết phụ kiện giao xe Sales, hãy dùng trường sourceSalesItemId.");
            }
        }
        if (sourceSalesItemId != null) {
            if (serviceRequestItemRepository != null
                    && serviceRequestItemRepository.existsById(sourceSalesItemId)) {
                throw business(HttpStatus.BAD_REQUEST, "INVALID_SOURCE_SALES_ITEM_NAMESPACE",
                        "ID này thuộc hạng mục tiếp nhận xưởng (service_request_items); vui lòng truyền vào trường sourceRequestItemId thay vì sourceSalesItemId.");
            }
            if (preDeliveryAccessoryItemRepository != null) {
                List<com.mekong.workshop.entity.PreDeliveryAccessoryItem> matches =
                        preDeliveryAccessoryItemRepository.findBySalesItemId(sourceSalesItemId);
                if (matches == null || matches.isEmpty()) {
                    throw business(HttpStatus.BAD_REQUEST, "SOURCE_SALES_ITEM_NOT_FOUND",
                            "sourceSalesItemId không tồn tại trong danh sách phụ kiện trước bàn giao từ Sales.");
                }
                if (preDeliveryAccessoryRequestRepository != null && card != null && card.getVin() != null) {
                    boolean matchesCurrentVinAndVersion = matches.stream().anyMatch(item ->
                            preDeliveryAccessoryRequestRepository.findById(item.getSalesRequestId())
                                    .filter(req -> card.getVin().equalsIgnoreCase(req.getVin()))
                                    .filter(req -> java.util.Objects.equals(req.getRequestVersion(), item.getRequestVersion()))
                                    .isPresent());
                    if (!matchesCurrentVinAndVersion) {
                        throw business(HttpStatus.BAD_REQUEST, "SOURCE_SALES_ITEM_MISMATCH",
                                "sourceSalesItemId không khớp VIN của Job Card hoặc không thuộc phiên bản yêu cầu phụ kiện hiện hành.");
                    }
                }
            }
        }
    }

    private void validatePolicyBillingParty(JobCard card, String billingParty) {
        if ("WARRANTY".equals(billingParty) && card.getWarrantyClaimId() == null) {
            throw business(HttpStatus.UNPROCESSABLE_ENTITY, "WARRANTY_CLAIM_REQUIRED",
                    "Task bảo hành cần Job Card liên kết hồ sơ bảo hành.");
        }
        if ("RECALL".equals(billingParty) && card.getRecallCampaignVinId() == null) {
            throw business(HttpStatus.UNPROCESSABLE_ENTITY, "RECALL_CAMPAIGN_REQUIRED",
                    "Task triệu hồi cần Job Card liên kết VIN chiến dịch.");
        }
    }

    private void ensureWarrantyClaimApproved(JobCard card, JobTask task, String targetStatus) {
        if (!"WARRANTY".equals(task.getBillingParty())
                || !Set.of("DISPATCHED", "IN_PROGRESS", "FINISHED").contains(targetStatus)) {
            return;
        }
        if (card.getWarrantyClaimId() == null || warrantyClaimRepository == null
                || warrantyClaimRepository.findById(card.getWarrantyClaimId())
                        .filter(claim -> "APPROVED".equalsIgnoreCase(claim.getStatus()))
                        .isEmpty()) {
            throw business(HttpStatus.CONFLICT, "WARRANTY_CLAIM_NOT_APPROVED",
                    "Chỉ được điều phối hoặc thi công task bảo hành khi hồ sơ đã được duyệt.");
        }
    }

    @org.springframework.beans.factory.annotation.Autowired
    public void setStatusHistoryRepository(JobCardStatusHistoryRepository repository) {
        this.statusHistoryRepository = repository;
    }

    @org.springframework.beans.factory.annotation.Autowired
    public void setWarrantyClaimRepository(WarrantyClaimRepository repository) {
        this.warrantyClaimRepository = repository;
    }


    @Transactional
    public JobTask create(UUID jobCardId, JobTask task) {
        return create(jobCardId, task, "system");
    }

    @Transactional
    public JobTask create(UUID jobCardId, JobTaskCreateRequest request, String changedBy) {
        if (request == null) {
            throw business(HttpStatus.BAD_REQUEST, "JOB_TASK_INVALID", "Thông tin hạng mục là bắt buộc.");
        }
        JobTask task = new JobTask();
        task.setTaskName(request.taskName());
        task.setOperationCode(request.operationCode());
        task.setStandardLaborHours(request.standardLaborHours());
        task.setHourlyRate(request.hourlyRate());
        task.setTaskType(request.taskType());
        String normalizedSourceType = normalizeSourceType(request.sourceType());
        task.setSourceType(normalizedSourceType);
        task.setBillingParty(request.billingParty());
        task.setNotes(request.notes());
        String requestedApprovalStatus = request.approvalStatus();
        if ("DIAGNOSIS_FINDING".equals(normalizedSourceType)) {
            if (request.taskType() != null && !request.taskType().isBlank()
                    && !"REPAIR".equalsIgnoreCase(request.taskType().trim())) {
                throw business(HttpStatus.BAD_REQUEST, "DIAGNOSIS_FINDING_TASK_TYPE_INVALID",
                        "Phát hiện chẩn đoán chỉ được tạo thành task REPAIR.");
            }
            if (requestedApprovalStatus != null && !requestedApprovalStatus.isBlank()
                    && !"PENDING_APPROVAL".equalsIgnoreCase(requestedApprovalStatus.trim())) {
                throw business(HttpStatus.BAD_REQUEST, "DIAGNOSIS_FINDING_APPROVAL_INVALID",
                        "Task từ phát hiện chẩn đoán phải chờ khách hàng duyệt.");
            }
            task.setTaskType("REPAIR");
            task.setApprovalStatus("PENDING_APPROVAL");
        } else if ((requestedApprovalStatus == null || requestedApprovalStatus.isBlank())
                && ("ADVISOR_ADDED".equals(normalizedSourceType))) {
            task.setApprovalStatus("PENDING_APPROVAL");
        } else if (task.getApprovalStatus() == null) {
            task.setApprovalStatus(requestedApprovalStatus);
        } else {
            task.setApprovalStatus(requestedApprovalStatus);
        }
        task.setSourceRequestItemId(request.sourceRequestItemId());
        task.setSourceSalesItemId(request.sourceSalesItemId());
        task.setSourceReportItemId(request.reportItemId());
        task.setApprovalOrigin(request.approvalOrigin() == null || request.approvalOrigin().isBlank()
                ? defaultApprovalOrigin(normalizedSourceType)
                : request.approvalOrigin());
        return create(jobCardId, task, changedBy);
    }

    @Transactional
    public JobTask create(UUID jobCardId, JobTask task, String changedBy) {
        JobCard card = lockJobCard(jobCardId);
        ensureTaskMutationAllowed(card);
        if (task == null) {
            throw business(HttpStatus.BAD_REQUEST, "JOB_TASK_INVALID", "Thông tin hạng mục là bắt buộc.");
        }
        if (task.getOperationCode() != null && !task.getOperationCode().isBlank()) {
            String operationCode = task.getOperationCode().trim().toUpperCase(Locale.ROOT);
            ServiceOperation operation = operationRepository.findByOperationCodeAndActiveTrue(operationCode)
                    .orElseThrow(() -> business(HttpStatus.BAD_REQUEST, "SERVICE_OPERATION_INVALID",
                            "Mã thao tác dịch vụ không hợp lệ hoặc đã ngừng hoạt động."));
            task.setOperationCode(operation.getOperationCode());
            task.setTaskName(operation.getName());
            task.setStandardLaborHours(operation.getStandardLaborHours());
            task.setHourlyRate(operation.getDefaultHourlyRate());
        } else {
            task.setOperationCode(null);
        }
        if (task.getTaskName() == null || task.getTaskName().isBlank()) {
            throw business(HttpStatus.BAD_REQUEST, "JOB_TASK_NAME_REQUIRED", "Tên hạng mục là bắt buộc.");
        }
        task.setTaskName(task.getTaskName().trim());
        task.setStandardLaborHours(task.getStandardLaborHours() == null
                ? BigDecimal.ZERO : task.getStandardLaborHours());
        task.setHourlyRate(task.getHourlyRate() == null ? BigDecimal.ZERO : task.getHourlyRate());
        if (task.getStandardLaborHours().signum() < 0 || task.getHourlyRate().signum() < 0) {
            throw business(HttpStatus.BAD_REQUEST, "JOB_TASK_AMOUNT_INVALID",
                    "Giờ công và đơn giá không được âm.");
        }
        task.setTaskType(normalizeTaskType(task.getTaskType()));
        task.setSourceType(normalizeSourceType(task.getSourceType()));
        task.setApprovalStatus(normalizeApprovalStatus(task.getApprovalStatus()));
        task.setApprovalOrigin(normalizeApprovalOrigin(task.getApprovalOrigin()));
        task.setBillingParty(normalizeBillingParty(task.getBillingParty()));
        validatePolicyTask(card, task);
        validateSourceItemNamespaces(card, task.getSourceRequestItemId(), task.getSourceSalesItemId());
        if ("DIAGNOSIS_FINDING".equals(task.getSourceType()) && task.getSourceReportItemId() == null) {
            throw business(HttpStatus.BAD_REQUEST, "REPORT_ITEM_REQUIRED",
                    "Task sinh từ phát hiện chẩn đoán cần reportItemId ổn định để chống trùng.");
        }
        if (task.getSourceReportItemId() != null) {
            JobTask existing = jobTaskRepository.findBySourceReportItemId(task.getSourceReportItemId())
                    .orElse(null);
            if (existing != null) {
                if (!jobCardId.equals(existing.getJobCardId())) {
                    throw business(HttpStatus.CONFLICT, "REPORT_ITEM_ALREADY_LINKED",
                            "Phát hiện kiểm tra đã được liên kết với Job Card khác.");
                }
                return existing;
            }
        }
        task.setJobCardId(jobCardId);
        task.setStatus("PENDING");
        task.setTechnicianId(null);
        task.setBayId(null);
        task.setUpdatedAt(OffsetDateTime.now(VIETNAM_ZONE));
        JobTask saved = jobTaskRepository.save(task);
        recordChange(card, saved, "TASK_CREATED", "task_type", null, saved.getTaskType(),
                "Thêm hạng mục phát sinh.", changedBy);
        return saved;
    }

    public List<JobTask> getByJobCard(UUID jobCardId) {
        return enrich(jobTaskRepository.findByJobCardId(jobCardId));
    }

    public List<JobTask> getByJobCard(UUID jobCardId, Authentication authentication) {
        if (hasRole(authentication, ROLE_TECHNICIAN)) {
            UUID technicianId = requireTechnicianId(authentication);
            return getTechnicianTasks(technicianId).stream()
                    .filter(task -> jobCardId.equals(task.getJobCardId()))
                    .toList();
        }
        if (!hasAnyRole(authentication, TASK_MANAGEMENT_ROLES)) {
            throw forbidden("Bạn không có quyền xem các hạng mục công việc.");
        }
        return getByJobCard(jobCardId);
    }

    public List<JobTask> getByTechnician(UUID technicianId) {
        return enrich(technicianId == null
                ? jobTaskRepository.findAll()
                : jobTaskRepository.findByTechnicianId(technicianId));
    }

    public List<JobTask> getByTechnician(UUID requestedTechnicianId, Authentication authentication) {
        if (hasRole(authentication, ROLE_TECHNICIAN)) {
            UUID authenticatedTechnicianId = requireTechnicianId(authentication);
            if (requestedTechnicianId != null && !requestedTechnicianId.equals(authenticatedTechnicianId)) {
                throw forbidden("Kỹ thuật viên chỉ được xem công việc được giao cho mình.");
            }
            return getTechnicianTasks(authenticatedTechnicianId);
        }
        if (!hasAnyRole(authentication, TASK_MANAGEMENT_ROLES)) {
            throw forbidden("Bạn không có quyền xem danh sách công việc kỹ thuật.");
        }
        return getByTechnician(requestedTechnicianId);
    }

    public Page<TechnicianTaskListResponse> getTechnicianTasksForList(
            UUID requestedTechnicianId,
            String status,
            LocalDate fromDate,
            LocalDate toDate,
            boolean includeHistorical,
            boolean includeFinished,
            Pageable pageable,
            Authentication authentication) {
        if (fromDate != null && toDate != null && fromDate.isAfter(toDate)) {
            throw business(HttpStatus.BAD_REQUEST, "INVALID_DATE_RANGE",
                    "fromDate không được sau toDate.");
        }
        if (toDate != null && toDate.equals(LocalDate.MAX)) {
            throw business(HttpStatus.BAD_REQUEST, "INVALID_DATE_RANGE",
                    "toDate nằm ngoài phạm vi được hỗ trợ.");
        }

        Optional<WorkshopPersonnel> loginTechnician = technicianForLogin(authentication);
        boolean technicianMode = hasRole(authentication, ROLE_TECHNICIAN) || loginTechnician.isPresent();
        UUID authenticatedTechnicianId = null;
        if (technicianMode) {
            authenticatedTechnicianId = loginTechnician
                    .map(WorkshopPersonnel::getId)
                    .orElseGet(() -> requireTechnicianId(authentication));
            if (requestedTechnicianId != null && !requestedTechnicianId.equals(authenticatedTechnicianId)) {
                throw forbidden("Kỹ thuật viên chỉ được xem công việc được giao cho mình.");
            }
        } else if (!hasAnyRole(authentication, TASK_MANAGEMENT_ROLES)) {
            throw forbidden("Bạn không có quyền xem danh sách công việc kỹ thuật.");
        }

        LocalDateTime fromAt = fromDate == null ? null : fromDate.atStartOfDay();
        LocalDateTime toExclusive = toDate == null ? null : toDate.plusDays(1).atStartOfDay();
        String normalizedStatus = status == null || status.isBlank()
                ? null : status.trim().toUpperCase(Locale.ROOT);
        boolean includeFinishedTasks = includeFinished || "FINISHED".equals(normalizedStatus);
        boolean explicitlyFiltered = normalizedStatus != null || fromAt != null || toExclusive != null
                || requestedTechnicianId != null;
        Page<JobTask> tasks = jobTaskRepository.findTechnicianTasksForList(
                requestedTechnicianId == null ? java.util.UUID.fromString("00000000-0000-0000-0000-000000000000") : requestedTechnicianId,
                authenticatedTechnicianId == null ? java.util.UUID.fromString("00000000-0000-0000-0000-000000000000") : authenticatedTechnicianId,
                technicianMode,
                requestedTechnicianId != null,
                normalizedStatus != null, normalizedStatus == null ? "" : normalizedStatus,
                fromAt != null, fromAt == null ? LocalDateTime.of(1970, 1, 1, 0, 0) : fromAt,
                toExclusive != null, toExclusive == null ? LocalDateTime.of(2100, 1, 1, 0, 0) : toExclusive,
                includeHistorical || includeFinishedTasks || explicitlyFiltered,
                LocalDateTime.now(VIETNAM_ZONE).minusDays(LIST_RECENT_DAYS),
                LIST_ACTIVE_STATUSES,
                includeFinishedTasks ? TECHNICIAN_VISIBLE_STATUSES_WITH_HISTORY : TECHNICIAN_VISIBLE_STATUSES,
                pageable);
        List<JobTask> enrichedTasks = enrich(tasks.getContent());
        Map<UUID, JobTask> enrichedById = enrichedTasks.stream()
                .collect(Collectors.toMap(JobTask::getId, task -> task));
        Set<UUID> jobCardIds = tasks.getContent().stream()
                .map(JobTask::getJobCardId)
                .filter(java.util.Objects::nonNull)
                .collect(Collectors.toCollection(LinkedHashSet::new));
        Map<UUID, JobCard> cardsById = jobCardIds.isEmpty() ? Map.of()
                : jobCardRepository.findAllById(jobCardIds).stream()
                        .collect(Collectors.toMap(JobCard::getId, card -> card));
        List<String> vins = cardsById.values().stream()
                .map(JobCard::getVin)
                .filter(java.util.Objects::nonNull)
                .distinct()
                .toList();
        Map<String, CustomerVehicle> vehiclesByVin = vins.isEmpty() ? Map.of()
                : customerVehicleRepository.findByVinIn(vins).stream()
                        .collect(Collectors.toMap(CustomerVehicle::getVin, vehicle -> vehicle));
        List<TechnicianTaskListResponse> responses = tasks.getContent().stream().map(task -> {
            JobTask enriched = enrichedById.get(task.getId());
            JobCard card = cardsById.get(task.getJobCardId());
            CustomerVehicle vehicle = card == null ? null : vehiclesByVin.get(card.getVin());
            return new TechnicianTaskListResponse(
                    task.getId(), task.getJobCardId(), task.getBayId(), task.getTechnicianId(),
                    task.getTaskName(), task.getOperationCode(), task.getStandardLaborHours(),
                    task.getHourlyRate(), task.getStatus(), task.getTaskType(), task.getApprovalStatus(),
                    task.getSourceType(), task.getSourceRequestItemId(), task.getSourceSalesItemId(), task.getNotes(),
                    task.getStartedAt(), task.getFinishedAt(),
                    enriched == null ? null : enriched.getTechnicianName(),
                    enriched == null ? null : enriched.getBayNumber(),
                    vehicle == null ? null : vehicle.getBrand() + " " + vehicle.getModel(),
                    vehicle == null ? null : vehicle.getLicensePlate(),
                    card == null ? null : card.getVin(),
                    card == null ? null : card.getJobCardNumber(),
                    vehicle == null ? null : vehicle.getCustomerName());
        }).toList();
        return new PageImpl<>(responses, tasks.getPageable(), tasks.getTotalElements());
    }

    private List<JobTask> getTechnicianTasks(UUID technicianId) {
        Set<UUID> cardIds = new LinkedHashSet<>();
        jobCardRepository.findByLeadTechnicianIdOrHelperTechnicianId(technicianId, technicianId).stream()
                .filter(card -> card.getHandedOffAt() != null)
                .map(JobCard::getId)
                .forEach(cardIds::add);
        jobTaskRepository.findByTechnicianId(technicianId).stream()
                .map(JobTask::getJobCardId)
                .filter(java.util.Objects::nonNull)
                .forEach(cardIds::add);
        if (cardIds.isEmpty()) {
            return List.of();
        }
        Map<UUID, JobCard> cards = jobCardRepository.findAllById(cardIds).stream()
                .filter(card -> card.getHandedOffAt() != null)
                .collect(Collectors.toMap(JobCard::getId, card -> card));
        if (cards.isEmpty()) {
            return List.of();
        }
        Set<String> visibleTaskStatuses = Set.of("DISPATCHED", "IN_PROGRESS", "PAUSED");
        return enrich(jobTaskRepository.findByJobCardIdIn(new ArrayList<>(cards.keySet())).stream()
                .filter(task -> visibleTaskStatuses.contains(task.getStatus()))
                .filter(task -> {
                    JobCard card = cards.get(task.getJobCardId());
                    return technicianId.equals(task.getTechnicianId())
                            || technicianId.equals(card.getLeadTechnicianId())
                            || technicianId.equals(card.getHelperTechnicianId());
                })
                .toList());
    }

    private List<JobTask> enrich(List<JobTask> tasks) {
        Set<UUID> technicianIds = tasks.stream().map(JobTask::getTechnicianId)
                .filter(java.util.Objects::nonNull).collect(Collectors.toCollection(LinkedHashSet::new));
        Set<Short> bayIds = tasks.stream().map(JobTask::getBayId)
                .filter(java.util.Objects::nonNull).collect(Collectors.toCollection(LinkedHashSet::new));
        Map<UUID, WorkshopPersonnel> personnelById = personnelRepository.findAllById(technicianIds).stream()
                .collect(Collectors.toMap(WorkshopPersonnel::getId, person -> person));
        Map<Short, com.mekong.workshop.entity.ServiceBay> baysById =
                serviceBayRepository.findAllById(bayIds).stream()
                        .collect(Collectors.toMap(com.mekong.workshop.entity.ServiceBay::getId, bay -> bay));
        for (JobTask task : tasks) {
            WorkshopPersonnel technician = personnelById.get(task.getTechnicianId());
            if (technician != null) {
                task.setTechnicianName(technician.getFullName());
            }
            com.mekong.workshop.entity.ServiceBay bay = baysById.get(task.getBayId());
            if (bay != null) {
                task.setBayNumber(bay.getBayNumber());
            }
        }
        return tasks;
    }

    @Transactional
    public JobTask updateStatus(UUID taskId, String status) {
        JobTask reference = jobTaskRepository.findById(taskId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Job task not found"));
        JobCard card = lockJobCard(reference.getJobCardId());
        JobTask task = jobTaskRepository.findByIdForUpdate(taskId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Job task not found"));
        if (!reference.getJobCardId().equals(task.getJobCardId())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Job task changed Job Card while its status was being updated");
        }
        return updateStatus(card, task, status, "system");
    }

    @Transactional
    public JobTask updateStatus(UUID jobCardId, UUID taskId, String status) {
        JobCard card = lockJobCard(jobCardId);
        JobTask task = jobTaskRepository.findByIdForUpdate(taskId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Job task not found"));
        if (!jobCardId.equals(task.getJobCardId())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Job task does not belong to the specified job card");
        }
        return updateStatus(card, task, status, "system");
    }

    @Transactional
    public JobTask updateStatus(UUID jobCardId, UUID taskId, String status, Authentication authentication) {
        JobCard card = lockJobCard(jobCardId);
        if (Set.of("COMPLETED", "CLOSED", "CANCELLED", "PAYMENT_PENDING", "QUOTED", "INSPECTION_COMPLETED")
                .contains(card.getStatus())) {
            throw business(HttpStatus.CONFLICT, "JOB_CARD_INVALID_STATE",
                    "Không thể cập nhật hạng mục trên Job Card đã đóng, đã hủy, đang thanh toán hoặc chờ duyệt báo giá.");
        }
        JobTask task = jobTaskRepository.findByIdForUpdate(taskId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Job task not found"));
        if (!jobCardId.equals(task.getJobCardId())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Job task does not belong to the specified job card");
        }
        authorizeTaskUpdate(task, authentication);
        String normalizedStatus = normalizeTaskStatus(status);
        if (Set.of("DISPATCHED", "IN_PROGRESS", "FINISHED").contains(normalizedStatus)
                && !Set.of("NOT_REQUIRED", "APPROVED").contains(task.getApprovalStatus())) {
            String code = "REJECTED".equals(task.getApprovalStatus())
                    ? "JOB_TASK_APPROVAL_REJECTED" : "JOB_TASK_APPROVAL_REQUIRED";
            throw new BusinessException(HttpStatus.CONFLICT, code,
                    "Hạng mục cần được khách hàng duyệt trước khi điều phối hoặc thực hiện.",
                    Map.of("approvalStatus", String.valueOf(task.getApprovalStatus())));
        }
        if (Set.of("IN_PROGRESS", "FINISHED").contains(normalizedStatus)
                && (task.getTechnicianId() == null || task.getBayId() == null)) {
            throw business(HttpStatus.CONFLICT, "JOB_TASK_ASSIGNMENT_REQUIRED",
                    "Cần phân công kỹ thuật viên và khoang trước khi thực hiện hạng mục.");
        }
        ensureWarrantyClaimApproved(card, task, normalizedStatus);
        return updateStatus(card, task, normalizedStatus, authentication.getName());
    }

    private JobTask updateStatus(JobCard card, JobTask task, String status, String changedBy) {
        String normalizedStatus = normalizeTaskStatus(status);
        if (Set.of("IN_PROGRESS", "FINISHED").contains(normalizedStatus)) {
            ensureQuotationApprovedForExecution(card, task);
        }
        if (normalizedStatus.equals(task.getStatus())) {
            if (Set.of("IN_PROGRESS", "FINISHED").contains(normalizedStatus)) {
                if (jobCardService == null) {
                    throw new IllegalStateException("JobCardService is required for task-driven status transitions");
                }
                jobCardService.advanceStatusFromTaskProgress(
                        task.getJobCardId(), changedBy, task.getTaskType());
            }
            return task;
        }
        if ("WARRANTY".equals(task.getBillingParty())
                && Set.of("DISPATCHED", "IN_PROGRESS", "FINISHED").contains(normalizedStatus)) {
            JobCard targetCard = card != null ? card : jobCardRepository.findById(task.getJobCardId())
                    .orElseThrow(() -> business(HttpStatus.NOT_FOUND, "JOB_CARD_NOT_FOUND",
                            "Không tìm thấy phiếu sửa chữa."));
            ensureWarrantyClaimApproved(targetCard, task, normalizedStatus);
        }
        if (!ALLOWED_TRANSITIONS.getOrDefault(task.getStatus(), List.of()).contains(normalizedStatus)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Không thể chuyển hạng mục từ " + task.getStatus() + " sang " + normalizedStatus + ".");
        }
        task.setStatus(normalizedStatus);
        task.setUpdatedAt(OffsetDateTime.now(VIETNAM_ZONE));

        if ("IN_PROGRESS".equals(normalizedStatus) && task.getStartedAt() == null) {
            task.setStartedAt(LocalDateTime.now(VIETNAM_ZONE));
        }
        if ("FINISHED".equals(normalizedStatus)) {
            task.setFinishedAt(LocalDateTime.now(VIETNAM_ZONE));
        }
        JobTask saved = jobTaskRepository.save(task);
        if ("FINISHED".equals(normalizedStatus)) {
            recalculateLaborAndQuotation(saved.getJobCardId());
        }
        String jobCardStatus = null;
        if ("IN_PROGRESS".equals(normalizedStatus) || "FINISHED".equals(normalizedStatus)) {
            if (jobCardService == null) {
                throw new IllegalStateException("JobCardService is required for task-driven status transitions");
            }
            jobCardStatus = jobCardService.advanceStatusFromTaskProgress(
                    saved.getJobCardId(), changedBy, saved.getTaskType());
        }
        publishTaskEvent("TASK_STATUS_UPDATED", saved, changedBy, jobCardStatus);
        return saved;
    }

    private void ensureQuotationApprovedForExecution(JobCard card, JobTask task) {
        if (card == null || task == null) {
            return;
        }
        List<JobTask> allTasks = jobTaskRepository.findByJobCardId(card.getId());
        if (allTasks == null || allTasks.isEmpty()) {
            allTasks = List.of(task);
        }
        if (!JobCardQuotationPolicy.isCustomerExecutionTaskRequiringQuotation(card, task, allTasks)) {
            return;
        }
        boolean approved = JobCardQuotationPolicy.hasApprovedQuotation(
                quotationRepository.findByJobCardId(card.getId()))
                || JobCardQuotationPolicy.hasApprovedQuotation(
                        quotationRepository.findByJobCardIdAndStatus(card.getId(), "APPROVED"));
        if (!approved) {
            throw business(HttpStatus.CONFLICT, "QUOTATION_NOT_APPROVED",
                    "Cần lập và được khách hàng duyệt báo giá trước khi bắt đầu hoặc hoàn tất thi công hạng mục tính phí.");
        }
    }

    private String normalizeTaskStatus(String status) {
        if (status == null || status.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Status is required");
        }
        String normalizedStatus = "COMPLETED".equalsIgnoreCase(status) ? "FINISHED" : status.toUpperCase(Locale.ROOT);
        if (!List.of("PENDING", "DISPATCHED", "IN_PROGRESS", "PAUSED", "FINISHED").contains(normalizedStatus)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid job task status: " + status);
        }
        return normalizedStatus;
    }

    @Transactional
    public JobTask assign(UUID jobCardId, UUID taskId, UUID technicianId, Short bayId) {
        return assign(jobCardId, taskId, technicianId, bayId, "system");
    }

    @Transactional
    public JobTask assign(UUID jobCardId, UUID taskId, UUID technicianId, Short bayId, String changedBy) {
        if (bayId == null) {
            throw business(HttpStatus.BAD_REQUEST, "ASSIGNMENT_BAY_REQUIRED",
                    "Cần chỉ định khoang sửa chữa trước khi phân công hạng mục.");
        }
        JobCard card = lockJobCard(jobCardId);
        ensureTaskMutationAllowed(card);
        requireAssignableJobCard(card);
        JobTask task = jobTaskRepository.findByIdForUpdate(taskId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Job task not found"));
        if (!jobCardId.equals(task.getJobCardId())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Job task does not belong to the specified job card");
        }
        if (!List.of("PENDING", "DISPATCHED").contains(task.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Chỉ có thể điều phối hạng mục đang chờ hoặc đã được phân công.");
        }
        if (!Set.of("NOT_REQUIRED", "APPROVED").contains(task.getApprovalStatus())) {
            String code = "REJECTED".equals(task.getApprovalStatus())
                    ? "JOB_TASK_APPROVAL_REJECTED" : "JOB_TASK_APPROVAL_REQUIRED";
            throw new BusinessException(HttpStatus.CONFLICT, code,
                    "Hạng mục cần được khách hàng duyệt trước khi điều phối.",
                    Map.of("approvalStatus", String.valueOf(task.getApprovalStatus())));
        }
        ensureWarrantyClaimApproved(card, task, "DISPATCHED");
        if (technicianId != null) {
            WorkshopPersonnel technician = personnelRepository.findByIdForUpdate(technicianId)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST,
                            "Kỹ thuật viên không tồn tại trong xưởng"));
            if (!technician.isActive() || !"TECHNICIAN".equalsIgnoreCase(technician.getRoleCode())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Kỹ thuật viên không tồn tại, không hoạt động hoặc sai vai trò");
            }
            if (jobTaskRepository.existsByTechnicianIdAndStatusInAndJobCardIdNot(
                    technicianId, RESOURCE_OCCUPYING_STATUSES, jobCardId)
                    || jobCardRepository.countActiveJobCardsUsingTechnician(
                    technicianId, jobCardId, List.of("IN_PROGRESS")) > 0) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Kỹ thuật viên đang bận");
            }
        }
        if (bayId != null) {
            if (serviceBayRepository.findActiveByIdForUpdate(bayId).isEmpty()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Khoang sửa chữa không tồn tại hoặc không hoạt động");
            }
            if (jobTaskRepository.existsByBayIdAndStatusInAndJobCardIdNot(
                    bayId, RESOURCE_OCCUPYING_STATUSES, jobCardId)
                    || jobCardRepository.countActiveJobCardsUsingBay(
                    bayId, jobCardId, List.of("IN_PROGRESS", "QC_PENDING", "QC_PASSED")) > 0) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Khoang sửa chữa đang bận");
            }
        }
        if (technicianId != null) {
            task.setTechnicianId(technicianId);
        }
        if (bayId != null) {
            task.setBayId(bayId);
        }
        task.setStatus("DISPATCHED");
        task.setUpdatedAt(OffsetDateTime.now(VIETNAM_ZONE));
        JobTask saved = jobTaskRepository.save(task);
        publishTaskEvent("NEW_TASK_DISPATCHED", saved, changedBy, null);
        return saved;
    }

    @Transactional
    public JobTask update(UUID jobCardId, UUID taskId, JobTaskUpdateRequest request, String changedBy) {
        return update(jobCardId, taskId, request, changedBy, null);
    }

    @Transactional
    public JobTask update(UUID jobCardId, UUID taskId, JobTaskUpdateRequest request,
                          Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            throw forbidden("Không xác định được người cập nhật hạng mục.");
        }
        return update(jobCardId, taskId, request, authentication.getName(), authentication);
    }

    private JobTask update(UUID jobCardId, UUID taskId, JobTaskUpdateRequest request,
                           String changedBy, Authentication authentication) {
        JobCard card = lockJobCard(jobCardId);
        boolean technician = hasRole(authentication, ROLE_TECHNICIAN);
        if (!technician) {
            ensureTaskMutationAllowed(card);
        }
        JobTask task = lockTaskForCard(jobCardId, taskId);
        if (technician) {
            if (request == null || request.notes() == null || request.taskName() != null
                    || request.operationCode() != null || request.standardLaborHours() != null
                    || request.billingParty() != null || request.sourceRequestItemId() != null
                    || request.sourceSalesItemId() != null) {
                throw business(HttpStatus.BAD_REQUEST, "TECHNICIAN_NOTES_ONLY",
                        "Kỹ thuật viên chỉ được cập nhật ghi chú kết quả kiểm tra.");
            }
            if (!Set.of("INTAKE", "INSPECTING", "IN_PROGRESS", "WAITING_PARTS").contains(card.getStatus())) {
                throw business(HttpStatus.CONFLICT, "JOB_CARD_INVALID_STATE",
                        "Chỉ có thể ghi kết quả khi Job Card đang tiếp nhận, kiểm tra hoặc thi công.");
            }
            if (!requireTechnicianId(authentication).equals(task.getTechnicianId())) {
                throw forbidden("Kỹ thuật viên chỉ được cập nhật công việc được giao cho mình.");
            }
            if (List.of("FINISHED", "CANCELLED").contains(task.getStatus())) {
                throw business(HttpStatus.CONFLICT, "JOB_TASK_INVALID_STATE",
                        "Không thể sửa hạng mục đã hoàn thành hoặc đã hủy.");
            }
            updateField(card, task, "notes", task.getNotes(), request.notes(),
                    "Kỹ thuật viên ghi kết quả kiểm tra.", changedBy);
            task.setNotes(request.notes());
            task.setUpdatedAt(OffsetDateTime.now(VIETNAM_ZONE));
            return jobTaskRepository.save(task);
        }
        if (List.of("FINISHED", "CANCELLED").contains(task.getStatus())) {
            throw business(HttpStatus.CONFLICT, "JOB_TASK_INVALID_STATE",
                    "Không thể sửa hạng mục đã hoàn thành hoặc đã hủy.");
        }
        if (request == null || (request.taskName() == null && request.operationCode() == null
                && request.standardLaborHours() == null && request.notes() == null
                && request.billingParty() == null && request.sourceRequestItemId() == null
                && request.sourceSalesItemId() == null)) {
            throw business(HttpStatus.BAD_REQUEST, "JOB_TASK_UPDATE_EMPTY",
                    "Cần truyền ít nhất một trường cần cập nhật.");
        }

        boolean changed = false;
        if (request.operationCode() != null) {
            if (request.operationCode().isBlank()) {
                throw business(HttpStatus.BAD_REQUEST, "SERVICE_OPERATION_REQUIRED",
                        "Mã thao tác không được để trống.");
            }
            String operationCode = request.operationCode().trim().toUpperCase(Locale.ROOT);
            ServiceOperation operation = operationRepository.findByOperationCodeAndActiveTrue(operationCode)
                    .orElseThrow(() -> business(HttpStatus.BAD_REQUEST, "SERVICE_OPERATION_INVALID",
                            "Mã thao tác dịch vụ không hợp lệ hoặc đã ngừng hoạt động."));
            changed |= updateField(card, task, "operation_code", task.getOperationCode(),
                    operation.getOperationCode(), "Cập nhật thao tác.", changedBy);
            task.setOperationCode(operation.getOperationCode());
            changed |= updateField(card, task, "task_name", task.getTaskName(),
                    operation.getName(), "Đồng bộ tên theo thao tác.", changedBy);
            task.setTaskName(operation.getName());
            changed |= updateField(card, task, "standard_labor_hours",
                    task.getStandardLaborHours(), operation.getStandardLaborHours(),
                    "Đồng bộ giờ công theo thao tác.", changedBy);
            task.setStandardLaborHours(operation.getStandardLaborHours());
            changed |= updateField(card, task, "hourly_rate", task.getHourlyRate(),
                    operation.getDefaultHourlyRate(), "Đồng bộ đơn giá theo thao tác.", changedBy);
            task.setHourlyRate(operation.getDefaultHourlyRate());
        } else {
            if (request.taskName() != null) {
                if (request.taskName().isBlank()) {
                    throw business(HttpStatus.BAD_REQUEST, "JOB_TASK_NAME_REQUIRED",
                            "Tên hạng mục không được để trống.");
                }
                String name = request.taskName().trim();
                changed |= updateField(card, task, "task_name", task.getTaskName(), name,
                        "Cập nhật tên hạng mục.", changedBy);
                task.setTaskName(name);
            }
            if (request.standardLaborHours() != null) {
                if (request.standardLaborHours().signum() < 0) {
                    throw business(HttpStatus.BAD_REQUEST, "JOB_TASK_AMOUNT_INVALID",
                            "Giờ công chuẩn không được âm.");
                }
                changed |= updateField(card, task, "standard_labor_hours",
                        task.getStandardLaborHours(), request.standardLaborHours(),
                        "Cập nhật giờ công chuẩn.", changedBy);
                task.setStandardLaborHours(request.standardLaborHours());
            }
        }
        if (request.notes() != null) {
            changed |= updateField(card, task, "notes", task.getNotes(), request.notes(),
                    "Cập nhật ghi chú hạng mục.", changedBy);
            task.setNotes(request.notes());
        }
        if (request.billingParty() != null) {
            String billingParty = normalizeBillingParty(request.billingParty());
            validatePolicyBillingParty(card, billingParty);
            if (!billingParty.equals(task.getBillingParty())) {
                if ("CUSTOMER".equals(billingParty) && !"CUSTOMER".equals(task.getBillingParty())) {
                    if (task.getOperationCode() == null) {
                        throw business(HttpStatus.UNPROCESSABLE_ENTITY, "CUSTOMER_BILLING_RATE_REQUIRED",
                                "Cần gán thao tác danh mục có đơn giá trước khi chuyển task sang khách hàng thanh toán.");
                    }
                    ServiceOperation operation = operationRepository
                            .findByOperationCodeAndActiveTrue(task.getOperationCode())
                            .orElseThrow(() -> business(HttpStatus.BAD_REQUEST, "SERVICE_OPERATION_INVALID",
                                    "Không tìm thấy thao tác dịch vụ đang hoạt động để định giá task."));
                    task.setHourlyRate(operation.getDefaultHourlyRate());
                    task.setApprovalStatus("IN_PACKAGE".equals(task.getApprovalOrigin())
                            ? "NOT_REQUIRED" : "PENDING_APPROVAL");
                } else if (!"CUSTOMER".equals(billingParty)) {
                    task.setHourlyRate(BigDecimal.ZERO);
                    task.setApprovalStatus("NOT_REQUIRED");
                }
                changed |= updateField(card, task, "billing_party", task.getBillingParty(),
                        billingParty, "Cập nhật bên chi trả hạng mục.", changedBy);
                task.setBillingParty(billingParty);
            }
        }
        UUID effectiveSourceRequestItemId = request.sourceRequestItemId() != null
                ? request.sourceRequestItemId() : task.getSourceRequestItemId();
        UUID effectiveSourceSalesItemId = request.sourceSalesItemId() != null
                ? request.sourceSalesItemId() : task.getSourceSalesItemId();
        if (request.sourceRequestItemId() != null || request.sourceSalesItemId() != null) {
            validateSourceItemNamespaces(card, effectiveSourceRequestItemId, effectiveSourceSalesItemId);
        }
        if (request.sourceRequestItemId() != null) {
            changed |= updateField(card, task, "source_request_item_id", task.getSourceRequestItemId(),
                    request.sourceRequestItemId(), "Cập nhật liên kết hạng mục nguồn.", changedBy);
            task.setSourceRequestItemId(request.sourceRequestItemId());
        }
        if (request.sourceSalesItemId() != null) {
            changed |= updateField(card, task, "source_sales_item_id", task.getSourceSalesItemId(),
                    request.sourceSalesItemId(), "Cập nhật liên kết hạng mục phụ kiện Sales.", changedBy);
            task.setSourceSalesItemId(request.sourceSalesItemId());
        }
        if (!changed) {
            return task;
        }
        task.setUpdatedAt(OffsetDateTime.now(VIETNAM_ZONE));
        return jobTaskRepository.save(task);
    }

    @Transactional
    public JobTask cancel(UUID jobCardId, UUID taskId, String reason, String changedBy) {
        JobCard card = lockJobCard(jobCardId);
        ensureTaskMutationAllowed(card);
        JobTask task = lockTaskForCard(jobCardId, taskId);
        if (List.of("FINISHED", "CANCELLED").contains(task.getStatus())) {
            throw business(HttpStatus.CONFLICT, "JOB_TASK_INVALID_STATE",
                    "Không thể hủy hạng mục đã hoàn thành hoặc đã hủy.");
        }
        if (reason == null || reason.isBlank()) {
            throw business(HttpStatus.BAD_REQUEST, "JOB_TASK_CANCEL_REASON_REQUIRED",
                    "Cần ghi lý do hủy hạng mục.");
        }
        String trimmedReason = reason.trim();
        ServiceQuotation activeQuotation = findActiveQuotationForTaskMutation(jobCardId);
        List<QuotationPart> quotationParts = activeQuotation == null
                ? List.of() : readQuotationParts(activeQuotation);
        List<QuotationPart> taskLinkedParts = quotationParts.stream()
                .filter(part -> part != null && taskId.equals(part.getTaskId()))
                .toList();
        if (activeQuotation != null && activeQuotation.getPartsReservedAt() != null
                && !taskLinkedParts.isEmpty() && partsClient != null) {
            ensureTaskPartsNotIssuedOrBackordered(jobCardId, taskLinkedParts);
        }

        String oldStatus = task.getStatus();
        task.setStatus("CANCELLED");
        task.setTechnicianId(null);
        task.setBayId(null);
        task.setUpdatedAt(OffsetDateTime.now(VIETNAM_ZONE));
        JobTask saved = jobTaskRepository.save(task);
        if (activeQuotation != null) {
            synchronizeQuotationAfterTaskCancellation(
                    jobCardId, saved, activeQuotation, quotationParts, taskLinkedParts, trimmedReason);
        }
        recordChange(card, saved, "TASK_CANCELLED", "status", oldStatus, "CANCELLED",
                trimmedReason, changedBy);
        jobCardService.advanceStatusFromTaskProgress(jobCardId, changedBy);
        return saved;
    }

    private ServiceQuotation findActiveQuotationForTaskMutation(UUID jobCardId) {
        List<ServiceQuotation> quotations = quotationRepository.findByJobCardId(jobCardId);
        if (quotations == null || quotations.isEmpty()) {
            return null;
        }
        return quotations.stream()
                .filter(q -> q != null && q.isCurrent()
                        && Set.of("DRAFT", "SENT_TO_CUSTOMER", "PARTIALLY_APPROVED", "APPROVED")
                                .contains(q.getStatus()))
                .findFirst()
                .orElseGet(() -> quotations.stream()
                        .filter(q -> q != null
                                && Set.of("PARTIALLY_APPROVED", "APPROVED").contains(q.getStatus())
                                && q.getPartsReservedAt() != null)
                        .max(java.util.Comparator.comparing(ServiceQuotation::getQuotationVersion,
                                java.util.Comparator.nullsFirst(java.util.Comparator.naturalOrder())))
                        .orElse(null));
    }

    private void ensureTaskPartsNotIssuedOrBackordered(UUID jobCardId, List<QuotationPart> taskLinkedParts) {
        Set<String> partNumbers = taskLinkedParts.stream()
                .map(QuotationPart::getPartNumber)
                .filter(code -> code != null && !code.isBlank())
                .map(code -> code.trim().toUpperCase(Locale.ROOT))
                .collect(Collectors.toSet());
        if (partNumbers.isEmpty()) {
            return;
        }
        List<PartsJobCardItemResponse> jobCardParts = partsClient.getJobCardParts(jobCardId);
        boolean issued = jobCardParts != null && jobCardParts.stream()
                .filter(item -> item != null && item.partNumber() != null
                        && partNumbers.contains(item.partNumber().trim().toUpperCase(Locale.ROOT)))
                .anyMatch(item -> item.quantityIssued() != null && item.quantityIssued() > 0);
        if (issued) {
            throw business(HttpStatus.CONFLICT, "JOB_TASK_PARTS_ALREADY_ISSUED",
                    "Không thể hủy hạng mục đã xuất kho phụ tùng. Vui lòng hoàn trả phụ tùng hoặc xử lý trên phiếu sửa chữa.");
        }
        List<PartsBackorderResponse> backorders = partsClient.getBackorders(jobCardId);
        boolean hasActiveBackorder = backorders != null && backorders.stream()
                .filter(po -> po != null && po.orderStatus() != null
                        && !"CANCELLED".equalsIgnoreCase(po.orderStatus().trim()))
                .anyMatch(po -> po.items() != null && po.items().stream()
                        .anyMatch(item -> item != null && item.partNumber() != null
                                && partNumbers.contains(item.partNumber().trim().toUpperCase(Locale.ROOT))));
        if (hasActiveBackorder) {
            throw business(HttpStatus.CONFLICT, "JOB_TASK_HAS_ACTIVE_BACKORDER",
                    "Không thể hủy hạng mục đang có đơn đặt hãng (backorder). Vui lòng hủy đơn backorder hoặc hủy toàn bộ phiếu sửa chữa.");
        }
    }

    private void synchronizeQuotationAfterTaskCancellation(
            UUID jobCardId,
            JobTask cancelledTask,
            ServiceQuotation quotation,
            List<QuotationPart> quotationParts,
            List<QuotationPart> taskLinkedParts,
            String reason) {
        List<JobTask> allTasks = new ArrayList<>();
        List<JobTask> fetched = jobTaskRepository.findByJobCardId(jobCardId);
        if (fetched != null) {
            for (JobTask existing : fetched) {
                if (existing == null) {
                    continue;
                }
                if (cancelledTask.getId() != null && cancelledTask.getId().equals(existing.getId())) {
                    allTasks.add(cancelledTask);
                } else {
                    allTasks.add(existing);
                }
            }
        }
        if (allTasks.stream().noneMatch(t -> cancelledTask.getId() != null && cancelledTask.getId().equals(t.getId()))) {
            allTasks.add(cancelledTask);
        }

        if (quotation.getPartsReservedAt() != null && !taskLinkedParts.isEmpty() && partsClient != null) {
            List<QuotationPart> remainingReservable = QuotationLineEligibility.reservableParts(quotationParts, allTasks);
            if (remainingReservable.isEmpty()) {
                partsClient.releaseParts(jobCardId, new PartsReleaseRequest(
                        quotation.getId(),
                        quotation.getQuotationVersion(),
                        "JOB_TASK_CANCELLED",
                        reason));
                quotation.setPartsReservedAt(null);
            } else {
                List<PartsReservationItemDTO> remainingItems = aggregateReservationItems(remainingReservable);
                int nextVersion = (quotation.getQuotationVersion() == null ? 1 : quotation.getQuotationVersion()) + 1;
                quotation.setQuotationVersion(nextVersion);
                partsClient.reserveParts(jobCardId, new PartsReservationRequest(
                        quotation.getId(),
                        nextVersion,
                        remainingItems,
                        "Cập nhật giữ chỗ sau khi hủy hạng mục"));
                quotation.setPartsReservedAt(LocalDateTime.now(VIETNAM_ZONE));
            }
        }

        BigDecimal inspectionFee = quotation.getTotalInspectionFee() == null
                ? BigDecimal.ZERO : quotation.getTotalInspectionFee();
        BigDecimal previousLabor = quotation.getTotalLaborCost() == null
                ? BigDecimal.ZERO : quotation.getTotalLaborCost();
        BigDecimal previousParts = quotation.getTotalPartsCost() == null
                ? BigDecimal.ZERO : quotation.getTotalPartsCost();
        BigDecimal oldSubtotal = previousLabor.add(previousParts).add(inspectionFee);
        BigDecimal taxRate;
        if (quotation.getTaxRate() != null) {
            taxRate = quotation.getTaxRate().setScale(2, RoundingMode.HALF_UP);
        } else {
            taxRate = oldSubtotal.signum() == 0
                    ? new BigDecimal("0.10")
                    : (quotation.getTaxAmount() == null ? BigDecimal.ZERO : quotation.getTaxAmount())
                            .divide(oldSubtotal, 6, RoundingMode.HALF_UP)
                            .setScale(2, RoundingMode.HALF_UP);
        }
        BigDecimal labor = allTasks.stream()
                .filter(QuotationLineEligibility::isEligibleTask)
                .map(t -> (t.getStandardLaborHours() == null ? BigDecimal.ZERO : t.getStandardLaborHours())
                        .multiply(t.getHourlyRate() == null ? BigDecimal.ZERO : t.getHourlyRate()))
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);
        BigDecimal parts = previousParts;
        if (!quotationParts.isEmpty()) {
            parts = QuotationLineEligibility.eligibleParts(quotationParts, allTasks).stream()
                    .map(part -> part.getUnitPrice().multiply(BigDecimal.valueOf(part.getQuantity())))
                    .reduce(BigDecimal.ZERO, BigDecimal::add)
                    .setScale(2, RoundingMode.HALF_UP);
        }
        BigDecimal tax = labor.add(parts).add(inspectionFee)
                .multiply(taxRate).setScale(2, RoundingMode.HALF_UP);
        quotation.setTotalLaborCost(labor);
        quotation.setTotalPartsCost(parts);
        quotation.setTaxRate(taxRate);
        quotation.setTaxAmount(tax);
        quotation.setGrandTotal(labor.add(parts).add(inspectionFee).add(tax)
                .setScale(2, RoundingMode.HALF_UP));
        quotation.setUpdatedAt(LocalDateTime.now(VIETNAM_ZONE));
        quotationRepository.save(quotation);
    }

    private List<PartsReservationItemDTO> aggregateReservationItems(List<QuotationPart> parts) {
        Map<String, Integer> qtyByNormalized = new java.util.LinkedHashMap<>();
        Map<String, String> originalByNormalized = new java.util.LinkedHashMap<>();
        for (QuotationPart part : parts) {
            if (part == null || part.getPartNumber() == null || part.getPartNumber().isBlank()
                    || part.getQuantity() == null || part.getQuantity() <= 0) {
                continue;
            }
            String trimmed = part.getPartNumber().trim();
            String normalized = trimmed.toUpperCase(Locale.ROOT);
            originalByNormalized.putIfAbsent(normalized, trimmed);
            qtyByNormalized.merge(normalized, part.getQuantity(), Integer::sum);
        }
        return qtyByNormalized.entrySet().stream()
                .map(entry -> new PartsReservationItemDTO(
                        originalByNormalized.get(entry.getKey()), entry.getValue()))
                .toList();
    }

    @Transactional
    public JobTask approve(UUID jobCardId, UUID taskId, JobTaskApprovalRequest request,
                           Authentication authentication) {
        return approve(jobCardId, taskId, request, authentication, null);
    }

    @Transactional
    public JobTask approve(UUID jobCardId, UUID taskId, JobTaskApprovalRequest request,
                           Authentication authentication, String authorization) {
        JobCard card = lockJobCard(jobCardId);
        UUID customerId = WorkshopCustomerIdentity.customerId(authentication);
        boolean serviceAdvisor = authentication != null && authentication.isAuthenticated()
                && hasRole(authentication, "ROLE_SERVICE_ADVISOR");
        if (customerId == null && !serviceAdvisor) {
            throw business(HttpStatus.FORBIDDEN, "JOB_TASK_APPROVAL_FORBIDDEN",
                    "Chỉ khách hàng hoặc Cố vấn dịch vụ được duyệt hạng mục.");
        }
        if (customerId != null && !customerId.equals(card.getCustomerId())) {
            throw business(HttpStatus.NOT_FOUND, "JOB_CARD_NOT_FOUND", "Không tìm thấy phiếu sửa chữa.");
        }
        if (Set.of("COMPLETED", "CLOSED", "CANCELLED", "PAYMENT_PENDING", "INSPECTION_COMPLETED")
                .contains(card.getStatus())) {
            throw business(HttpStatus.CONFLICT, "JOB_CARD_INVALID_STATE",
                    "Không thể duyệt hạng mục trên Job Card đã đóng, đã hủy hoặc đang thanh toán.");
        }
        if (request == null || request.status() == null) {
            throw business(HttpStatus.BAD_REQUEST, "JOB_TASK_APPROVAL_STATUS_REQUIRED",
                    "Trạng thái duyệt là bắt buộc.");
        }
        String status = request.status().trim().toUpperCase(Locale.ROOT);
        if (!Set.of("APPROVED", "REJECTED").contains(status)) {
            throw business(HttpStatus.BAD_REQUEST, "JOB_TASK_APPROVAL_STATUS_INVALID",
                    "Chỉ có thể duyệt APPROVED hoặc từ chối REJECTED.");
        }
        if ("REJECTED".equals(status) && (request.reason() == null || request.reason().isBlank())) {
            throw business(HttpStatus.BAD_REQUEST, "JOB_TASK_REJECTION_REASON_REQUIRED",
                    "Cần ghi lý do từ chối hạng mục.");
        }
        JobTask task = lockTaskForCard(jobCardId, taskId);
        if (Set.of("CANCELLED", "FINISHED").contains(task.getStatus())) {
            throw business(HttpStatus.CONFLICT, "JOB_TASK_INVALID_STATE",
                    "Không thể duyệt hạng mục đã hủy hoặc đã hoàn thành.");
        }
        if (!"PENDING_APPROVAL".equals(task.getApprovalStatus())) {
            throw business(HttpStatus.CONFLICT, "JOB_TASK_ALREADY_DECIDED",
                    "Hạng mục không còn chờ khách hàng duyệt.");
        }
        if (serviceAdvisor) {
            boolean quoteSent = quotationRepository.findByJobCardId(jobCardId).stream()
                    .anyMatch(quotation -> quotation.isCurrent()
                            && "SENT_TO_CUSTOMER".equals(quotation.getStatus()));
            if (quoteSent) {
                if (identityCustomerClient == null) {
                    throw business(HttpStatus.SERVICE_UNAVAILABLE, "CUSTOMER_PORTAL_LOOKUP_UNAVAILABLE",
                            "Không thể kiểm tra tài khoản portal của khách hàng.");
                }
                if (identityCustomerClient.hasPortalAccount(card.getCustomerId(), authorization)) {
                    throw business(HttpStatus.CONFLICT, "CUSTOMER_ACTION_REQUIRED",
                            "Khách hàng có tài khoản portal; cần khách tự duyệt hoặc từ chối từng hạng mục.");
                }
            }
        }
        String oldStatus = task.getApprovalStatus();
        task.setApprovalStatus(status);
        task.setApprovalReason(request.reason() == null ? null : request.reason().trim());
        task.setDecidedBy(customerId == null ? authentication.getName() : customerId.toString());
        task.setDecidedAt(LocalDateTime.now(VIETNAM_ZONE));
        task.setDecisionSource(customerId == null ? "STAFF_ON_BEHALF" : "CUSTOMER_PORTAL");
        task.setUpdatedAt(OffsetDateTime.now(VIETNAM_ZONE));
        JobTask saved = jobTaskRepository.save(task);
        recordChange(card, saved, "TASK_APPROVAL_UPDATED", "approval_status", oldStatus, status,
                request.reason(), authentication.getName());
        synchronizeQuotationAfterItemDecision(card, saved, customerId == null
                ? authentication.getName() : "CUSTOMER", customerId == null ? "COUNTER" : "PORTAL");
        return saved;
    }

    private JobTask lockTaskForCard(UUID jobCardId, UUID taskId) {
        JobTask task = jobTaskRepository.findByIdForUpdate(taskId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Job task not found"));
        if (!jobCardId.equals(task.getJobCardId())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Job task does not belong to the specified job card");
        }
        return task;
    }

    private JobCard lockJobCard(UUID jobCardId) {
        return jobCardRepository.findByIdForUpdate(jobCardId)
                .orElseThrow(() -> business(HttpStatus.NOT_FOUND, "JOB_CARD_NOT_FOUND",
                        "Không tìm thấy phiếu sửa chữa."));
    }

    private void ensureTaskMutationAllowed(JobCard card) {
        if ("QUOTED".equals(card.getStatus())) {
            throw business(HttpStatus.CONFLICT, "JOB_CARD_QUOTATION_LOCKED",
                    "Không thể thay đổi hạng mục khi báo giá đang chờ khách hàng duyệt.");
        }
        if (!EDITABLE_JOB_CARD_STATUSES.contains(card.getStatus())) {
            throw business(HttpStatus.CONFLICT, "JOB_CARD_TASKS_LOCKED",
                    "Trạng thái Job Card hiện tại không cho phép thay đổi hoặc phân công hạng mục.");
        }
        boolean quoteAwaitingDecision = quotationRepository.findByJobCardId(card.getId()).stream()
                .anyMatch(quotation -> quotation.isCurrent()
                        && Set.of("SENT_TO_CUSTOMER", "PARTIALLY_APPROVED").contains(quotation.getStatus()));
        if (quoteAwaitingDecision) {
            throw business(HttpStatus.CONFLICT, "JOB_CARD_QUOTATION_LOCKED",
                    "Không thể thay đổi hạng mục khi báo giá đã được gửi cho khách hàng.");
        }
    }

    private void requireAssignableJobCard(JobCard card) {
        List<String> missingFields = new java.util.ArrayList<>();
        if (card.getVin() == null || card.getVin().isBlank()) missingFields.add("vin");
        if (card.getIntakeOdometer() == null) missingFields.add("intakeOdometer");
        if (card.getFuelLevel() == null || card.getFuelLevel().isBlank()) missingFields.add("fuelLevel");
        if (card.getInitialSymptoms() == null || card.getInitialSymptoms().isBlank()) {
            missingFields.add("initialSymptoms");
        }
        if (card.getServiceAdvisorId() == null) missingFields.add("serviceAdvisorId");
        if (card.getForemanId() == null) missingFields.add("foremanId");
        if (!missingFields.isEmpty()) {
            throw new BusinessException(HttpStatus.UNPROCESSABLE_ENTITY, "JOB_CARD_INCOMPLETE",
                    "Bổ sung thông tin bắt buộc của Job Card trước khi phân công.",
                    Map.of("missingFields", missingFields));
        }
    }

    private boolean updateField(JobCard card, JobTask task, String field,
                                Object oldValue, Object newValue, String reason, String changedBy) {
        if (java.util.Objects.equals(oldValue, newValue)) {
            return false;
        }
        recordChange(card, task, "TASK_UPDATED", field, stringValue(oldValue), stringValue(newValue),
                reason, changedBy);
        return true;
    }

    private void recordChange(JobCard card, JobTask task, String action, String field,
                              String oldValue, String newValue, String reason, String changedBy) {
        JobCardChangeLog change = new JobCardChangeLog();
        change.setJobCardId(card.getId());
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

    private String normalizeTaskType(String taskType) {
        String value = taskType == null || taskType.isBlank() ? "REPAIR" : taskType.trim().toUpperCase(Locale.ROOT);
        if (!TASK_TYPES.contains(value)) {
            throw business(HttpStatus.BAD_REQUEST, "JOB_TASK_TYPE_INVALID", "Loại hạng mục không hợp lệ.");
        }
        return value;
    }

    private String normalizeApprovalStatus(String status) {
        String value = status == null || status.isBlank()
                ? "NOT_REQUIRED" : status.trim().toUpperCase(Locale.ROOT);
        if (!APPROVAL_STATUSES.contains(value)) {
            throw business(HttpStatus.BAD_REQUEST, "JOB_TASK_APPROVAL_STATUS_INVALID",
                    "Trạng thái duyệt hạng mục không hợp lệ.");
        }
        return value;
    }

    private String normalizeSourceType(String sourceType) {
        String value = sourceType == null || sourceType.isBlank()
                ? "ADVISOR_ADDED" : sourceType.trim().toUpperCase(Locale.ROOT);
        if (!SOURCE_TYPES.contains(value)) {
            throw business(HttpStatus.BAD_REQUEST, "JOB_TASK_SOURCE_TYPE_INVALID",
                    "Nguồn tạo hạng mục không hợp lệ.");
        }
        return value;
    }

    private String normalizeApprovalOrigin(String origin) {
        String value = origin == null || origin.isBlank()
                ? "RECEPTION_ADDON" : origin.trim().toUpperCase(Locale.ROOT);
        if (!APPROVAL_ORIGINS.contains(value)) {
            throw business(HttpStatus.BAD_REQUEST, "JOB_TASK_APPROVAL_ORIGIN_INVALID",
                    "Nguồn duyệt hạng mục không hợp lệ.");
        }
        return value;
    }

    private String defaultApprovalOrigin(String sourceType) {
        return switch (sourceType) {
            case "DIAGNOSIS_FINDING" -> "INSPECTION_FINDING";
            case "ADVISOR_ADDED" -> "EXTRA_WORK";
            case "INSPECTION_PACKAGE" -> "IN_PACKAGE";
            default -> "RECEPTION_ADDON";
        };
    }

    private void synchronizeQuotationAfterItemDecision(
            JobCard card, JobTask decidedTask, String actor, String channel) {
        ServiceQuotation quotation = quotationRepository.findByJobCardId(card.getId()).stream()
                .filter(ServiceQuotation::isCurrent)
                .filter(item -> Set.of("SENT_TO_CUSTOMER", "PARTIALLY_APPROVED").contains(item.getStatus()))
                .findFirst().orElse(null);
        if (quotation == null) {
            return;
        }
        List<JobTask> tasks = jobTaskRepository.findByJobCardId(card.getId());
        List<JobTask> decisionTasks = tasks.stream()
                .filter(task -> !"IN_PACKAGE".equals(task.getApprovalOrigin()))
                .filter(task -> !"DIAGNOSIS".equals(task.getTaskType()))
                .filter(task -> !"CANCELLED".equals(task.getStatus()))
                .toList();
        if (decisionTasks.isEmpty()) {
            return;
        }
        boolean pending = decisionTasks.stream()
                .anyMatch(task -> "PENDING_APPROVAL".equals(task.getApprovalStatus()));
        boolean approved = decisionTasks.stream()
                .anyMatch(task -> Set.of("APPROVED", "NOT_REQUIRED").contains(task.getApprovalStatus()));
        boolean rejected = decisionTasks.stream()
                .anyMatch(task -> "REJECTED".equals(task.getApprovalStatus()));
        if (pending) {
            quotation.setStatus(approved || rejected ? "PARTIALLY_APPROVED" : "SENT_TO_CUSTOMER");
        } else if (approved && !rejected) {
            quotation.setStatus("APPROVED");
        } else if (approved) {
            quotation.setStatus("PARTIALLY_APPROVED");
        } else if (rejected) {
            quotation.setStatus("REJECTED");
            quotation.setCustomerRejectedAt(LocalDateTime.now(VIETNAM_ZONE));
        } else {
            return;
        }

        BigDecimal inspectionFee = quotation.getTotalInspectionFee() == null
                ? BigDecimal.ZERO : quotation.getTotalInspectionFee();
        BigDecimal previousLabor = quotation.getTotalLaborCost() == null
                ? BigDecimal.ZERO : quotation.getTotalLaborCost();
        BigDecimal previousParts = quotation.getTotalPartsCost() == null
                ? BigDecimal.ZERO : quotation.getTotalPartsCost();
        BigDecimal oldSubtotal = previousLabor.add(previousParts).add(inspectionFee);
        BigDecimal taxRate;
        if (quotation.getTaxRate() != null) {
            taxRate = quotation.getTaxRate().setScale(2, java.math.RoundingMode.HALF_UP);
        } else {
            taxRate = oldSubtotal.signum() == 0
                    ? new BigDecimal("0.10")
                    : (quotation.getTaxAmount() == null ? BigDecimal.ZERO : quotation.getTaxAmount())
                            .divide(oldSubtotal, 6, java.math.RoundingMode.HALF_UP)
                            .setScale(2, java.math.RoundingMode.HALF_UP);
        }
        BigDecimal labor = tasks.stream()
                .filter(QuotationLineEligibility::isEligibleTask)
                .map(task -> (task.getStandardLaborHours() == null ? BigDecimal.ZERO : task.getStandardLaborHours())
                        .multiply(task.getHourlyRate() == null ? BigDecimal.ZERO : task.getHourlyRate()))
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, java.math.RoundingMode.HALF_UP);
        BigDecimal parts = previousParts;
        List<QuotationPart> quotationParts = readQuotationParts(quotation);
        if (!quotationParts.isEmpty()) {
            parts = QuotationLineEligibility.eligibleParts(quotationParts, tasks).stream()
                    .map(part -> part.getUnitPrice().multiply(BigDecimal.valueOf(part.getQuantity())))
                    .reduce(BigDecimal.ZERO, BigDecimal::add)
                    .setScale(2, java.math.RoundingMode.HALF_UP);
        }
        BigDecimal tax = labor.add(parts).add(inspectionFee)
                .multiply(taxRate).setScale(2, java.math.RoundingMode.HALF_UP);
        quotation.setTotalLaborCost(labor);
        quotation.setTotalPartsCost(parts);
        quotation.setTaxRate(taxRate);
        quotation.setTaxAmount(tax);
        quotation.setGrandTotal(labor.add(parts).add(inspectionFee).add(tax)
                .setScale(2, java.math.RoundingMode.HALF_UP));
        if (Set.of("APPROVED", "PARTIALLY_APPROVED").contains(quotation.getStatus())) {
            if ("APPROVED".equals(quotation.getStatus())) {
                quotation.setApprovedBy(decidedTask.getDecidedBy() == null
                        ? null : parseUuidOrNull(decidedTask.getDecidedBy()));
                quotation.setApprovalChannel(channel);
                quotation.setApprovedAt(decidedTask.getDecidedAt());
                quotation.setCustomerApprovedAt(decidedTask.getDecidedAt());
            } else {
                quotation.setApprovedBy(null);
                quotation.setApprovalChannel(null);
                quotation.setApprovedAt(null);
                quotation.setCustomerApprovedAt(null);
            }
            if (partsClient != null) {
                releaseSupersededQuotationsBeforeItemReserve(quotation);
                if (!quotationParts.isEmpty()) {
                    List<QuotationPart> reservableParts = QuotationLineEligibility.reservableParts(quotationParts, tasks);
                    if (!reservableParts.isEmpty()) {
                        List<PartsReservationItemDTO> items = aggregateReservationItems(reservableParts);
                        int currentVersion = quotation.getQuotationVersion() == null ? 1 : quotation.getQuotationVersion();
                        int targetVersion = quotation.getPartsReservedAt() != null
                                ? currentVersion + 1
                                : currentVersion;
                        partsClient.reserveParts(card.getId(), new PartsReservationRequest(
                                quotation.getId(),
                                targetVersion,
                                items,
                                "APPROVED".equals(quotation.getStatus())
                                        ? "Quotation approved" : "Quotation partially approved"));
                        quotation.setQuotationVersion(targetVersion);
                        quotation.setPartsReservedAt(LocalDateTime.now(VIETNAM_ZONE));
                    } else if (quotation.getPartsReservedAt() != null) {
                        partsClient.releaseParts(card.getId(), new PartsReleaseRequest(
                                quotation.getId(),
                                quotation.getQuotationVersion(),
                                "QUOTATION_PARTIALLY_APPROVED_EMPTY_PARTS",
                                "Giải phóng giữ chỗ do không còn phụ tùng được duyệt"));
                        quotation.setPartsReservedAt(null);
                    }
                }
            }
        } else {
            if ("REJECTED".equals(quotation.getStatus())
                    && quotation.getPartsReservedAt() != null && partsClient != null) {
                partsClient.releaseParts(card.getId(), new PartsReleaseRequest(
                        quotation.getId(),
                        quotation.getQuotationVersion(),
                        "QUOTATION_REJECTED",
                        "Giải phóng giữ chỗ do khách hàng từ chối hạng mục"));
                quotation.setPartsReservedAt(null);
            }
            quotation.setApprovedBy(null);
            quotation.setApprovalChannel(null);
            quotation.setApprovedAt(null);
            quotation.setCustomerApprovedAt(null);
        }
        quotation.setUpdatedAt(LocalDateTime.now(VIETNAM_ZONE));
        quotationRepository.save(quotation);

        if (Set.of("APPROVED", "PARTIALLY_APPROVED").contains(quotation.getStatus())
                && "QUOTED".equals(card.getStatus())) {
            setJobCardStatus(card, "CUSTOMER_APPROVED", actor);
        } else if ("REJECTED".equals(quotation.getStatus()) && "QUOTED".equals(card.getStatus())) {
            String reopenStatus = card.getInspectionPackageCode() != null
                    || "GENERAL_REPAIR".equals(card.getServiceType()) ? "INSPECTING" : "INTAKE";
            setJobCardStatus(card, reopenStatus, actor);
        }
    }

    private void releaseSupersededQuotationsBeforeItemReserve(ServiceQuotation targetQuotation) {
        if (partsClient == null || targetQuotation == null || targetQuotation.getJobCardId() == null) {
            return;
        }
        List<ServiceQuotation> allForCard = quotationRepository.findByJobCardId(targetQuotation.getJobCardId());
        if (allForCard == null || allForCard.isEmpty()) {
            return;
        }
        List<ServiceQuotation> priorReserved = allForCard.stream()
                .filter(other -> other != null
                        && !java.util.Objects.equals(targetQuotation.getId(), other.getId())
                        && other.getPartsReservedAt() != null
                        && !readQuotationParts(other).isEmpty())
                .toList();
        if (priorReserved.isEmpty()) {
            return;
        }
        List<PartsJobCardItemResponse> existingJobCardParts =
                partsClient.getJobCardParts(targetQuotation.getJobCardId());
        boolean hasIssuedParts = existingJobCardParts != null && existingJobCardParts.stream()
                .anyMatch(item -> item != null && item.quantityIssued() != null && item.quantityIssued() > 0);
        if (hasIssuedParts) {
            throw business(HttpStatus.CONFLICT, "PRIOR_QUOTATION_PARTS_ALREADY_ISSUED",
                    "Báo giá trước đó đã có phụ tùng xuất kho. Cần phối hợp kho phụ tùng xử lý trước khi giữ chỗ báo giá bổ sung.");
        }
        for (ServiceQuotation prior : priorReserved) {
            partsClient.releaseParts(targetQuotation.getJobCardId(), new PartsReleaseRequest(
                    prior.getId(),
                    prior.getQuotationVersion(),
                    "QUOTATION_SUPERSEDED",
                    "Giải phóng giữ chỗ báo giá cũ trước khi giữ chỗ báo giá mới"));
            prior.setPartsReservedAt(null);
            prior.setUpdatedAt(LocalDateTime.now(VIETNAM_ZONE));
        }
        quotationRepository.saveAll(priorReserved);
    }

    private UUID parseUuidOrNull(String value) {
        try {
            return UUID.fromString(value);
        } catch (IllegalArgumentException exception) {
            return null;
        }
    }

    private List<QuotationPart> readQuotationParts(ServiceQuotation quotation) {
        String partsItems = quotation.getPartsItems();
        if (partsItems == null || partsItems.isBlank()) {
            return List.of();
        }
        try {
            ObjectMapper mapper = objectMapper == null ? new ObjectMapper() : objectMapper;
            return mapper.readValue(partsItems,
                    mapper.getTypeFactory().constructCollectionType(List.class, QuotationPart.class));
        } catch (Exception exception) {
            throw business(HttpStatus.BAD_REQUEST, "QUOTATION_PARTS_INVALID",
                    "Báo giá chứa danh sách phụ tùng không hợp lệ.");
        }
    }

    private void setJobCardStatus(JobCard card, String status, String changedBy) {
        card.setStatus(status);
        jobCardRepository.save(card);
        JobCardStatusHistory history = new JobCardStatusHistory();
        history.setJobCardId(card.getId());
        history.setStatus(status);
        history.setChangedBy(changedBy);
        history.setChangedAt(LocalDateTime.now(VIETNAM_ZONE));
        if (statusHistoryRepository == null) {
            throw new IllegalStateException("Job Card status history repository is not configured");
        }
        statusHistoryRepository.save(history);
    }

    private String stringValue(Object value) {
        return value == null ? null : value.toString();
    }

    private BusinessException business(HttpStatus status, String code, String message) {
        return new BusinessException(status, code, message);
    }

    private void recalculateLaborAndQuotation(UUID jobCardId) {
        List<JobTask> allTasks = jobTaskRepository.findByJobCardId(jobCardId);
        BigDecimal approvedLaborCost = allTasks.stream()
                .filter(QuotationLineEligibility::isEligibleTask)
                .map(task -> (task.getStandardLaborHours() == null ? BigDecimal.ZERO : task.getStandardLaborHours())
                        .multiply(task.getHourlyRate() == null ? BigDecimal.ZERO : task.getHourlyRate()))
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);
        BigDecimal quotableLaborCost = allTasks.stream()
                .filter(QuotationLineEligibility::isQuotableTask)
                .map(task -> (task.getStandardLaborHours() == null ? BigDecimal.ZERO : task.getStandardLaborHours())
                        .multiply(task.getHourlyRate() == null ? BigDecimal.ZERO : task.getHourlyRate()))
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);
        for (ServiceQuotation quotation : quotationRepository.findByJobCardId(jobCardId)) {
            if (quotation != null
                    && quotation.isCurrent()
                    && !"APPROVED".equals(quotation.getStatus())
                    && !"REJECTED".equals(quotation.getStatus())) {
                BigDecimal laborCost = "PARTIALLY_APPROVED".equals(quotation.getStatus())
                        ? approvedLaborCost : quotableLaborCost;
                BigDecimal taxRate = (quotation.getTaxRate() == null
                        ? new BigDecimal("0.10") : quotation.getTaxRate())
                        .setScale(2, RoundingMode.HALF_UP);
                quotation.setTotalLaborCost(laborCost);
                BigDecimal totalPartsCost = quotation.getTotalPartsCost() == null
                        ? BigDecimal.ZERO : quotation.getTotalPartsCost();
                BigDecimal inspectionFee = quotation.getTotalInspectionFee() == null
                        ? BigDecimal.ZERO : quotation.getTotalInspectionFee();
                BigDecimal taxAmount = laborCost.add(totalPartsCost).add(inspectionFee)
                        .multiply(taxRate)
                        .setScale(2, RoundingMode.HALF_UP);
                quotation.setTaxRate(taxRate);
                quotation.setTaxAmount(taxAmount);
                quotation.setGrandTotal(laborCost.add(totalPartsCost).add(inspectionFee).add(taxAmount)
                        .setScale(2, RoundingMode.HALF_UP));
                quotation.setUpdatedAt(LocalDateTime.now(VIETNAM_ZONE));
                quotationRepository.save(quotation);
            }
        }
    }

    @Transactional
    public JobTask complete(UUID taskId) {
        return updateStatus(taskId, "FINISHED");
    }

    @Transactional
    public JobTask complete(UUID jobCardId, UUID taskId) {
        return updateStatus(jobCardId, taskId, "FINISHED");
    }

    @Transactional
    public JobTask complete(UUID jobCardId, UUID taskId, Authentication authentication) {
        return updateStatus(jobCardId, taskId, "FINISHED", authentication);
    }

    private void authorizeTaskUpdate(JobTask task, Authentication authentication) {
        Optional<WorkshopPersonnel> loginTechnician = technicianForLogin(authentication);
        if (hasRole(authentication, ROLE_TECHNICIAN)) {
            UUID technicianId = loginTechnician
                    .map(WorkshopPersonnel::getId)
                    .orElseGet(() -> requireTechnicianId(authentication));
            if (!technicianId.equals(task.getTechnicianId())) {
                throw forbidden("Kỹ thuật viên chỉ được cập nhật công việc được giao cho mình.");
            }
            return;
        }
        if (loginTechnician.isPresent()) {
            if (!loginTechnician.get().getId().equals(task.getTechnicianId())) {
                throw forbidden("Kỹ thuật viên chỉ được cập nhật công việc được giao cho mình.");
            }
            return;
        }
        if (!hasAnyRole(authentication, TASK_MANAGEMENT_ROLES)) {
            throw forbidden("Bạn không có quyền cập nhật công việc này.");
        }
    }

    private Optional<WorkshopPersonnel> technicianForLogin(Authentication authentication) {
        String username = WorkshopPersonnelIdentity.loginIdentity(authentication);
        if (username == null || username.isBlank()) {
            return Optional.empty();
        }
        Optional<WorkshopPersonnel> personnel = personnelRepository.findByLoginUsername(username);
        if (personnel.isEmpty() || !"TECHNICIAN".equalsIgnoreCase(personnel.get().getRoleCode())) {
            return Optional.empty();
        }
        if (!personnel.get().isActive()) {
            throw forbidden("Tài khoản kỹ thuật viên chưa được liên kết với nhân sự Workshop đang hoạt động.");
        }
        return personnel;
    }

    private UUID requireTechnicianId(Authentication authentication) {
        return WorkshopPersonnelIdentity.findActive(authentication, "TECHNICIAN", personnelRepository)
                .map(WorkshopPersonnel::getId)
                .orElseThrow(() -> forbidden(
                        "Tài khoản kỹ thuật viên chưa được liên kết với nhân sự Workshop đang hoạt động."));
    }

    private boolean hasRole(Authentication authentication, String role) {
        return authentication != null && authentication.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .anyMatch(role::equals);
    }

    private boolean hasAnyRole(Authentication authentication, List<String> roles) {
        return authentication != null && authentication.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .anyMatch(roles::contains);
    }

    private ResponseStatusException forbidden(String message) {
        return new ResponseStatusException(HttpStatus.FORBIDDEN, message);
    }

    private void publishTaskEvent(String eventType, JobTask task, String changedBy, String jobCardStatus) {
        JobTask enrichedTask = enrich(List.of(task)).get(0);
        ServiceProgressEvent event = new ServiceProgressEvent(eventType, TaskProgressPayload.from(enrichedTask),
                changedBy == null || changedBy.isBlank() ? "system" : changedBy,
                OffsetDateTime.now(VIETNAM_ZONE).toString(), jobCardStatus);
        ServiceProgressEvents.publishAfterCommit(messagingTemplate, event);
    }
}
