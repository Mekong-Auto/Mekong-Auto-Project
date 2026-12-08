package com.mekong.workshop.service;

import com.mekong.workshop.dto.ServiceProgressEvent;
import com.mekong.workshop.dto.TaskProgressPayload;
import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.entity.WorkshopPersonnel;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.ServiceBayRepository;
import com.mekong.workshop.repository.ServiceQuotationRepository;
import com.mekong.workshop.repository.WorkshopPersonnelRepository;
import com.mekong.workshop.repository.ServiceOperationRepository;
import com.mekong.workshop.entity.ServiceQuotation;
import com.mekong.workshop.entity.ServiceOperation;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@Service
public class JobTaskService {

    private static final ZoneId VIETNAM_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final String ROLE_TECHNICIAN = "ROLE_TECHNICIAN";
    private static final List<String> TASK_MANAGEMENT_ROLES =
            List.of("ROLE_SERVICE_ADVISOR", "ROLE_FOREMAN_QC");
    private static final List<String> RESOURCE_OCCUPYING_STATUSES =
            List.of("DISPATCHED", "IN_PROGRESS", "PAUSED");
    private static final Map<String, List<String>> ALLOWED_TRANSITIONS = Map.of(
            "PENDING", List.of("DISPATCHED", "IN_PROGRESS"),
            "DISPATCHED", List.of("IN_PROGRESS"),
            "IN_PROGRESS", List.of("PAUSED", "FINISHED"),
            "PAUSED", List.of("IN_PROGRESS", "FINISHED"),
            "FINISHED", List.of());

    private final JobTaskRepository jobTaskRepository;
    private final ServiceQuotationRepository quotationRepository;
    private final ServiceBayRepository serviceBayRepository;
    private final WorkshopPersonnelRepository personnelRepository;
    private final ServiceOperationRepository operationRepository;
    private final SimpMessagingTemplate messagingTemplate;

    public JobTaskService(JobTaskRepository jobTaskRepository,
                          ServiceQuotationRepository quotationRepository,
                          ServiceBayRepository serviceBayRepository,
                          WorkshopPersonnelRepository personnelRepository,
                          ServiceOperationRepository operationRepository,
                          SimpMessagingTemplate messagingTemplate) {
        this.jobTaskRepository = jobTaskRepository;
        this.quotationRepository = quotationRepository;
        this.serviceBayRepository = serviceBayRepository;
        this.personnelRepository = personnelRepository;
        this.operationRepository = operationRepository;
        this.messagingTemplate = messagingTemplate;
    }


    @Transactional
    public JobTask create(UUID jobCardId, JobTask task) {
        if (task.getOperationCode() != null && !task.getOperationCode().isBlank()) {
            String operationCode = task.getOperationCode().trim().toUpperCase(Locale.ROOT);
            ServiceOperation operation = operationRepository.findByOperationCodeAndActiveTrue(operationCode)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST,
                            "Mã thao tác dịch vụ không hợp lệ hoặc đã ngừng hoạt động."));
            task.setOperationCode(operation.getOperationCode());
            task.setTaskName(operation.getName());
            task.setStandardLaborHours(operation.getStandardLaborHours());
            task.setHourlyRate(operation.getDefaultHourlyRate());
        } else {
            task.setOperationCode(null);
        }
        task.setJobCardId(jobCardId);
        task.setStatus("PENDING");
        task.setTechnicianId(null);
        task.setBayId(null);
        task.setUpdatedAt(OffsetDateTime.now(VIETNAM_ZONE));
        return jobTaskRepository.save(task);
    }

    public List<JobTask> getByJobCard(UUID jobCardId) {
        return enrich(jobTaskRepository.findByJobCardId(jobCardId));
    }

    public List<JobTask> getByJobCard(UUID jobCardId, Authentication authentication) {
        if (hasRole(authentication, ROLE_TECHNICIAN)) {
            UUID technicianId = requireTechnicianId(authentication);
            return enrich(jobTaskRepository.findByJobCardId(jobCardId).stream()
                    .filter(task -> technicianId.equals(task.getTechnicianId()))
                    .toList());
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
            return getByTechnician(authenticatedTechnicianId);
        }
        if (!hasAnyRole(authentication, TASK_MANAGEMENT_ROLES)) {
            throw forbidden("Bạn không có quyền xem danh sách công việc kỹ thuật.");
        }
        return getByTechnician(requestedTechnicianId);
    }

    private List<JobTask> enrich(List<JobTask> tasks) {
        return tasks.stream().peek(task -> {
            if (task.getTechnicianId() != null) {
                personnelRepository.findById(task.getTechnicianId())
                        .ifPresent(person -> task.setTechnicianName(person.getFullName()));
            }
            if (task.getBayId() != null) {
                serviceBayRepository.findById(task.getBayId())
                        .ifPresent(bay -> task.setBayNumber(bay.getBayNumber()));
            }
        }).toList();
    }

    @Transactional
    public JobTask updateStatus(UUID taskId, String status) {
        JobTask task = jobTaskRepository.findByIdForUpdate(taskId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Job task not found"));
        return updateStatus(task, status);
    }

    @Transactional
    public JobTask updateStatus(UUID jobCardId, UUID taskId, String status) {
        JobTask task = jobTaskRepository.findByIdForUpdate(taskId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Job task not found"));
        if (!jobCardId.equals(task.getJobCardId())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Job task does not belong to the specified job card");
        }
        return updateStatus(task, status);
    }

    @Transactional
    public JobTask updateStatus(UUID jobCardId, UUID taskId, String status, Authentication authentication) {
        JobTask task = jobTaskRepository.findByIdForUpdate(taskId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Job task not found"));
        if (!jobCardId.equals(task.getJobCardId())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Job task does not belong to the specified job card");
        }
        authorizeTaskUpdate(task, authentication);
        return updateStatus(task, status, authentication.getName());
    }

    private JobTask updateStatus(JobTask task, String status) {
        return updateStatus(task, status, "system");
    }

    private JobTask updateStatus(JobTask task, String status, String changedBy) {
        if (status == null || status.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Status is required");
        }
        String normalizedStatus = "COMPLETED".equalsIgnoreCase(status) ? "FINISHED" : status.toUpperCase(Locale.ROOT);
        if (!List.of("PENDING", "DISPATCHED", "IN_PROGRESS", "PAUSED", "FINISHED").contains(normalizedStatus)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid job task status: " + status);
        }
        if (normalizedStatus.equals(task.getStatus())) {
            return task;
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
        publishTaskEvent("TASK_STATUS_UPDATED", saved, changedBy, null);
        return saved;
    }

    @Transactional
    public JobTask assign(UUID jobCardId, UUID taskId, UUID technicianId, Short bayId) {
        return assign(jobCardId, taskId, technicianId, bayId, "system");
    }

    @Transactional
    public JobTask assign(UUID jobCardId, UUID taskId, UUID technicianId, Short bayId, String changedBy) {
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
        if ("REJECTED".equals(task.getApprovalStatus())
                || ("PENDING_APPROVAL".equals(task.getApprovalStatus())
                        && !"DIAGNOSIS".equals(task.getTaskType()))) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Hạng mục cần được khách hàng duyệt trước khi điều phối.");
        }
        if (technicianId != null) {
            WorkshopPersonnel technician = personnelRepository.findByIdForUpdate(technicianId)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST,
                            "Kỹ thuật viên không tồn tại trong xưởng"));
            if (!"TECHNICIAN".equalsIgnoreCase(technician.getRoleCode())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Nhân sự được chọn không có vai trò kỹ thuật viên");
            }
            if (jobTaskRepository.existsByTechnicianIdAndStatusInAndIdNot(
                    technicianId, RESOURCE_OCCUPYING_STATUSES, taskId)) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Kỹ thuật viên đang bận");
            }
        }
        if (bayId != null) {
            if (serviceBayRepository.findActiveByIdForUpdate(bayId).isEmpty()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Khoang sửa chữa không tồn tại hoặc không hoạt động");
            }
            if (jobTaskRepository.existsByBayIdAndStatusInAndIdNot(
                    bayId, RESOURCE_OCCUPYING_STATUSES, taskId)) {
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

    private void recalculateLaborAndQuotation(UUID jobCardId) {
        BigDecimal laborCost = jobTaskRepository.findByJobCardId(jobCardId).stream()
                .filter(task -> "FINISHED".equals(task.getStatus()))
                .map(task -> task.getStandardLaborHours().multiply(task.getHourlyRate()))
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);
        for (ServiceQuotation quotation : quotationRepository.findByJobCardId(jobCardId)) {
            if (!"APPROVED".equals(quotation.getStatus()) && !"REJECTED".equals(quotation.getStatus())) {
                quotation.setTotalLaborCost(laborCost);
                BigDecimal totalPartsCost = quotation.getTotalPartsCost() == null
                        ? BigDecimal.ZERO : quotation.getTotalPartsCost();
                BigDecimal taxAmount = laborCost.add(totalPartsCost)
                        .multiply(new BigDecimal("0.10"))
                        .setScale(2, RoundingMode.HALF_UP);
                quotation.setTaxAmount(taxAmount);
                quotation.setGrandTotal(laborCost.add(totalPartsCost).add(taxAmount)
                        .setScale(2, RoundingMode.HALF_UP));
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
        if (hasRole(authentication, ROLE_TECHNICIAN)) {
            UUID technicianId = requireTechnicianId(authentication);
            if (!technicianId.equals(task.getTechnicianId())) {
                throw forbidden("Kỹ thuật viên chỉ được cập nhật công việc được giao cho mình.");
            }
            return;
        }
        if (!hasAnyRole(authentication, TASK_MANAGEMENT_ROLES)) {
            throw forbidden("Bạn không có quyền cập nhật công việc này.");
        }
    }

    private UUID requireTechnicianId(Authentication authentication) {
        String principal = authentication.getName();
        WorkshopPersonnel personnel = null;
        try {
            personnel = personnelRepository.findById(UUID.fromString(principal)).orElse(null);
        } catch (IllegalArgumentException ignored) {
            // Standalone Basic-auth accounts use their login username as the principal.
        }
        if (personnel == null) {
            personnel = personnelRepository.findByLoginUsername(principal).orElse(null);
        }
        if (personnel == null || !"TECHNICIAN".equals(personnel.getRoleCode())) {
            throw forbidden("Tài khoản kỹ thuật viên chưa được liên kết với nhân sự Workshop.");
        }
        return personnel.getId();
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
