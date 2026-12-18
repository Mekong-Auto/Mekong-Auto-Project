package com.mekong.workshop.service;

import com.mekong.workshop.util.WorkshopPersonnelIdentity;
import com.mekong.workshop.dto.ServiceProgressEvent;
import com.mekong.workshop.dto.TaskProgressPayload;
import com.mekong.workshop.entity.QcInspection;
import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.entity.WorkshopPersonnel;
import com.mekong.workshop.repository.QcInspectionRepository;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.WorkshopPersonnelRepository;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Service
public class QcInspectionService {

    private static final ZoneId VIETNAM_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private final QcInspectionRepository inspectionRepository;
    private final JobCardRepository jobCardRepository;
    private final JobTaskRepository jobTaskRepository;
    private final JobCardService jobCardService;
    private final WorkshopPersonnelRepository personnelRepository;
    private final SimpMessagingTemplate messagingTemplate;

    public QcInspectionService(QcInspectionRepository inspectionRepository,
                               JobCardRepository jobCardRepository,
                               JobTaskRepository jobTaskRepository,
                               JobCardService jobCardService,
                               WorkshopPersonnelRepository personnelRepository,
                               SimpMessagingTemplate messagingTemplate) {
        this.inspectionRepository = inspectionRepository;
        this.jobCardRepository = jobCardRepository;
        this.jobTaskRepository = jobTaskRepository;
        this.jobCardService = jobCardService;
        this.personnelRepository = personnelRepository;
        this.messagingTemplate = messagingTemplate;
    }

    @Transactional
    public QcInspection create(QcInspection inspection, Authentication authentication) {
        var jobCard = inspection.getJobCardId() == null ? null
                : jobCardRepository.findByIdForUpdate(inspection.getJobCardId()).orElse(null);
        if (jobCard == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Job card not found");
        }
        if (!"QC_PENDING".equals(jobCard.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Chỉ có thể kiểm tra chất lượng khi Job Card đang ở trạng thái QC_PENDING.");
        }
        List<JobTask> tasks = jobTaskRepository.findByJobCardId(jobCard.getId()).stream()
                .filter(task -> !"CANCELLED".equals(task.getStatus()))
                .toList();
        if (tasks.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Không còn hạng mục công việc đang hoạt động để nghiệm thu QC.");
        }
        if (tasks.stream().anyMatch(task -> !"FINISHED".equals(task.getStatus()))) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Tất cả hạng mục công việc phải hoàn thành trước khi nghiệm thu QC.");
        }
        String result = inspection.getResult() == null
                ? "" : inspection.getResult().trim().toUpperCase(Locale.ROOT);
        if (!List.of("PASSED", "FAILED").contains(result)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Kết quả QC chỉ nhận PASSED hoặc FAILED.");
        }
        inspection.setResult(result);
        String failureReason = inspection.getFailureReason() == null
                ? null : inspection.getFailureReason().trim();
        if ("FAILED".equals(result) && (failureReason == null || failureReason.isBlank())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Cần ghi rõ lý do QC không đạt để chuyển Job Card về sửa lại.");
        }
        if (failureReason != null && failureReason.length() > 1000) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Lý do QC không được vượt quá 1000 ký tự.");
        }
        inspection.setFailureReason(failureReason);
        inspection.setInspectorId(resolveInspectorId(authentication));
        if (inspection.getInspectedAt() == null) {
            inspection.setInspectedAt(LocalDateTime.now(VIETNAM_ZONE));
        }
        if (inspection.getTestDriveRequired() == null) {
            inspection.setTestDriveRequired(false);
        }
        String jobCardStatus = jobCard.getStatus();
        if ("PASSED".equals(result)) {
            jobCard = jobCardService.markQcPassed(jobCard, authentication.getName());
            jobCardStatus = jobCard.getStatus();
        } else {
            jobCard = jobCardService.markQcFailed(jobCard, failureReason, authentication.getName());
            jobCardStatus = jobCard.getStatus();
        }
        QcInspection saved = inspectionRepository.save(inspection);
        saved.setJobCardStatus(jobCardStatus);
        tasks.stream().findFirst().ifPresent(task -> {
            ServiceProgressEvent event = new ServiceProgressEvent("TASK_STATUS_UPDATED",
                    TaskProgressPayload.from(task), "QC",
                    OffsetDateTime.now(VIETNAM_ZONE).toString(), null);
            ServiceProgressEvents.publishAfterCommit(messagingTemplate, event);
        });
        return saved;
    }

    private UUID resolveInspectorId(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Không xác định được nhân sự nghiệm thu QC.");
        }
        boolean authorizedRole = authentication.getAuthorities().stream()
                .map(org.springframework.security.core.GrantedAuthority::getAuthority)
                .anyMatch(role -> List.of("ROLE_FOREMAN_QC", "ROLE_SERVICE_ADVISOR").contains(role));
        if (!authorizedRole) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Tài khoản không có quyền nghiệm thu QC.");
        }
        return java.util.stream.Stream.of("FOREMAN_QC", "SERVICE_ADVISOR")
                .map(role -> WorkshopPersonnelIdentity.findActive(authentication, role, personnelRepository))
                .flatMap(java.util.Optional::stream)
                .map(WorkshopPersonnel::getId)
                .findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN,
                        "Tài khoản chưa được liên kết với nhân sự có quyền nghiệm thu QC."));
    }

    public List<QcInspection> getByJobCard(UUID jobCardId) {
        return inspectionRepository.findByJobCardId(jobCardId);
    }
}
