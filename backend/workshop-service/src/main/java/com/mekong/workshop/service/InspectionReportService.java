package com.mekong.workshop.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.dto.InspectionReportDTO;
import com.mekong.workshop.dto.InspectionReportItemDTO;
import com.mekong.workshop.dto.InspectionReportItemUpdateRequest;
import com.mekong.workshop.entity.*;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.repository.*;
import com.mekong.workshop.util.WorkshopPersonnelIdentity;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.*;

@Service
public class InspectionReportService {
    private static final ZoneId VIETNAM_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final Set<String> ITEM_STATUSES = Set.of("PASS", "NEEDS_WORK", "NOT_CHECKED");

    private final InspectionReportRepository reportRepository;
    private final InspectionReportItemRepository itemRepository;
    private final JobCardRepository jobCardRepository;
    private final JobTaskRepository jobTaskRepository;
    private final InspectionGroupRepository groupRepository;
    private final InspectionPackageRepository packageRepository;
    private final WorkshopPersonnelRepository personnelRepository;
    private final ObjectMapper objectMapper;

    public InspectionReportService(
            InspectionReportRepository reportRepository,
            InspectionReportItemRepository itemRepository,
            JobCardRepository jobCardRepository,
            JobTaskRepository jobTaskRepository,
            InspectionGroupRepository groupRepository,
            InspectionPackageRepository packageRepository,
            WorkshopPersonnelRepository personnelRepository,
            ObjectMapper objectMapper) {
        this.reportRepository = reportRepository;
        this.itemRepository = itemRepository;
        this.jobCardRepository = jobCardRepository;
        this.jobTaskRepository = jobTaskRepository;
        this.groupRepository = groupRepository;
        this.packageRepository = packageRepository;
        this.personnelRepository = personnelRepository;
        this.objectMapper = objectMapper;
    }

    @Transactional
    public InspectionReportDTO getOrCreate(UUID jobCardId, Authentication authentication) {
        requireRole(authentication, "TECHNICIAN", "FOREMAN_QC", "SERVICE_ADVISOR", "ADMIN",
                "SYSTEM_ADMIN", "GENERAL_MANAGER", "MANAGER", "GM");
        JobCard card = jobCardRepository.findById(jobCardId)
                .orElseThrow(() -> business(HttpStatus.NOT_FOUND, "JOB_CARD_NOT_FOUND",
                        "Không tìm thấy Job Card."));
        enforceReadScope(card, authentication);
        if (card.getInspectionPackageCode() == null) {
            throw business(HttpStatus.CONFLICT, "INSPECTION_PACKAGE_REQUIRED",
                    "Job Card không có gói kiểm tra.");
        }
        InspectionReport report = reportRepository.findFirstByJobCardIdOrderByCreatedAtDesc(jobCardId)
                .orElse(null);
        if (report == null) {
            JobCard lockedCard = jobCardRepository.findByIdForUpdate(jobCardId)
                    .orElseThrow(() -> business(HttpStatus.NOT_FOUND, "JOB_CARD_NOT_FOUND",
                            "Không tìm thấy Job Card."));
            enforceReadScope(lockedCard, authentication);
            if (lockedCard.getInspectionPackageCode() == null) {
                throw business(HttpStatus.CONFLICT, "INSPECTION_PACKAGE_REQUIRED",
                        "Job Card không có gói kiểm tra.");
            }
            report = reportRepository.findFirstByJobCardIdOrderByCreatedAtDesc(jobCardId)
                    .orElse(null);
            if (report == null) {
                report = createReport(lockedCard);
            }
        }
        return toDTO(report, authentication);
    }

    private InspectionReport createReport(JobCard card) {
        InspectionReport report = new InspectionReport();
        report.setJobCardId(card.getId());
        report.setInspectionPackageCode(card.getInspectionPackageCode());
        report.setStatus("DRAFT");
        report.setCreatedAt(LocalDateTime.now(VIETNAM_ZONE));
        report.setUpdatedAt(report.getCreatedAt());
        report = reportRepository.saveAndFlush(report);

        List<String> systemCodes = readJsonList(card.getInspectionSystemCodes());
        if (systemCodes.isEmpty()) {
            systemCodes = groupRepository.findByActiveTrueOrderBySortOrderAscCodeAsc().stream()
                    .map(InspectionGroup::getCode).toList();
        }
        createItems(report, systemCodes);
        return report;
    }

    @Transactional
    public void resetForPackageSelection(JobCard card, String packageCode, List<String> systemCodes) {
        InspectionReport report = reportRepository.findFirstByJobCardIdOrderByCreatedAtDesc(card.getId())
                .flatMap(existing -> reportRepository.findByIdForUpdate(existing.getId()))
                .orElse(null);
        if (report == null) {
            return;
        }
        if ("ACCEPTED".equals(report.getStatus())) {
            throw business(HttpStatus.CONFLICT, "INSPECTION_PACKAGE_LOCKED",
                    "Không thể đổi gói sau khi báo cáo kiểm tra đã được nghiệm thu.");
        }
        report.setInspectionPackageCode(packageCode);
        report.setStatus("DRAFT");
        report.setSubmittedBy(null);
        report.setSubmittedAt(null);
        report.setForemanAcceptedBy(null);
        report.setForemanAcceptedAt(null);
        report.setUpdatedAt(LocalDateTime.now(VIETNAM_ZONE));
        report = reportRepository.save(report);
        List<InspectionReportItem> existingItems =
                itemRepository.findByInspectionReportIdOrderBySystemGroupCodeAscItemNameAsc(report.getId());
        itemRepository.deleteAll(existingItems);
        itemRepository.flush();
        createItems(report, systemCodes);
    }

    private void createItems(InspectionReport report, List<String> systemCodes) {
        for (String systemCode : systemCodes) {
            InspectionGroup group = groupRepository.findById(systemCode)
                    .orElseThrow(() -> business(HttpStatus.UNPROCESSABLE_ENTITY,
                            "INSPECTION_SYSTEM_INVALID", "Nhóm hệ thống trong lựa chọn không còn tồn tại."));
            List<String> groupItems = readJsonList(group.getItems());
            if (groupItems.isEmpty()) {
                createItem(report, systemCode, null, "Kiểm tra hệ thống " + group.getName(), null);
            } else {
                int index = 0;
                for (String name : groupItems) {
                    createItem(report, systemCode, systemCode + "-" + (++index), name, null);
                }
            }
        }
    }

    private void createItem(InspectionReport report, String systemCode, String itemCode,
                            String itemName, UUID technicianId) {
        InspectionReportItem item = new InspectionReportItem();
        item.setInspectionReportId(report.getId());
        item.setSystemGroupCode(systemCode);
        item.setItemCode(itemCode);
        item.setItemName(itemName);
        item.setStatus("NOT_CHECKED");
        item.setMeasurements("{}");
        item.setAssignedTechnicianId(technicianId);
        item.setCreatedAt(LocalDateTime.now(VIETNAM_ZONE));
        item.setUpdatedAt(item.getCreatedAt());
        itemRepository.save(item);
    }

    @Transactional
    public InspectionReportDTO get(UUID jobCardId, Authentication authentication) {
        return getOrCreate(jobCardId, authentication);
    }

    @Transactional
    public InspectionReportItemDTO updateItem(
            UUID jobCardId, UUID reportId, UUID itemId,
            InspectionReportItemUpdateRequest request, Authentication authentication) {
        requireRole(authentication, "TECHNICIAN", "FOREMAN_QC", "SERVICE_ADVISOR", "ADMIN",
                "SYSTEM_ADMIN", "GENERAL_MANAGER", "MANAGER", "GM");
        InspectionReport report = reportRepository.findByIdForUpdate(reportId)
                .orElseThrow(() -> business(HttpStatus.NOT_FOUND, "INSPECTION_REPORT_NOT_FOUND",
                        "Không tìm thấy báo cáo kiểm tra."));
        if (!report.getJobCardId().equals(jobCardId)) {
            throw business(HttpStatus.BAD_REQUEST, "INSPECTION_REPORT_JOB_CARD_MISMATCH",
                    "Báo cáo không thuộc Job Card này.");
        }
        JobCard card = jobCardRepository.findById(jobCardId)
                .orElseThrow(() -> business(HttpStatus.NOT_FOUND, "JOB_CARD_NOT_FOUND",
                        "Không tìm thấy Job Card."));
        if (!Set.of("INTAKE", "INSPECTING").contains(card.getStatus())) {
            throw business(HttpStatus.CONFLICT, "INSPECTION_REPORT_INVALID_JOB_CARD_STATE",
                    "Chỉ có thể cập nhật báo cáo khi Job Card đang tiếp nhận hoặc kiểm tra.");
        }
        if ("ACCEPTED".equals(report.getStatus())) {
            throw business(HttpStatus.CONFLICT, "INSPECTION_REPORT_LOCKED",
                    "Báo cáo đã được quản đốc nghiệm thu và bị khóa.");
        }
        InspectionReportItem item = itemRepository.findById(itemId)
                .orElseThrow(() -> business(HttpStatus.NOT_FOUND, "INSPECTION_REPORT_ITEM_NOT_FOUND",
                        "Không tìm thấy hạng mục kiểm tra."));
        if (!item.getInspectionReportId().equals(reportId)) {
            throw business(HttpStatus.BAD_REQUEST, "INSPECTION_REPORT_ITEM_MISMATCH",
                    "Hạng mục không thuộc báo cáo này.");
        }
        if (request == null || request.status() == null) {
            throw business(HttpStatus.BAD_REQUEST, "INSPECTION_ITEM_STATUS_REQUIRED",
                    "Trạng thái hạng mục là bắt buộc.");
        }
        String status = request.status().trim().toUpperCase(Locale.ROOT);
        if (!ITEM_STATUSES.contains(status)) {
            throw business(HttpStatus.BAD_REQUEST, "INSPECTION_ITEM_STATUS_INVALID",
                    "Trạng thái phải là PASS, NEEDS_WORK hoặc NOT_CHECKED.");
        }

        if (hasRole(authentication, "TECHNICIAN")) {
            if (request.assignedTechnicianId() != null
                    && !request.assignedTechnicianId().equals(item.getAssignedTechnicianId())) {
                throw business(HttpStatus.FORBIDDEN, "INSPECTION_ASSIGNMENT_FORBIDDEN",
                        "Kỹ thuật viên không được thay đổi người được phân công.");
            }
            UUID technicianId = WorkshopPersonnelIdentity.findActive(
                            authentication, "TECHNICIAN", personnelRepository)
                    .map(WorkshopPersonnel::getId)
                    .orElseThrow(() -> business(HttpStatus.FORBIDDEN, "JOB_CARD_FORBIDDEN",
                            "Không xác định được kỹ thuật viên."));
            boolean assigned = Objects.equals(item.getAssignedTechnicianId(), technicianId)
                    || (item.getAssignedTechnicianId() == null
                        && (Objects.equals(card.getLeadTechnicianId(), technicianId)
                            || Objects.equals(card.getHelperTechnicianId(), technicianId)));
            if (!assigned) {
                throw business(HttpStatus.FORBIDDEN, "INSPECTION_ITEM_NOT_ASSIGNED",
                        "Kỹ thuật viên không được giao hạng mục kiểm tra này.");
            }
        }
        item.setStatus(status);
        item.setFindings(trimToNull(request.findings()));
        if (request.assignedTechnicianId() != null) {
            WorkshopPersonnel assigned = personnelRepository.findById(request.assignedTechnicianId())
                    .orElseThrow(() -> business(HttpStatus.BAD_REQUEST, "TECHNICIAN_NOT_FOUND",
                            "Không tìm thấy kỹ thuật viên được phân công."));
            if (!assigned.isActive() || !"TECHNICIAN".equalsIgnoreCase(assigned.getRoleCode())) {
                throw business(HttpStatus.BAD_REQUEST, "TECHNICIAN_NOT_AVAILABLE",
                        "Người được phân công phải là kỹ thuật viên đang hoạt động.");
            }
            item.setAssignedTechnicianId(request.assignedTechnicianId());
        }
        if (request.measurements() != null) {
            item.setMeasurements(writeJson(request.measurements()));
        }
        UUID actor = actorPersonnelId(authentication);
        item.setSubmittedBy(actor);
        item.setSubmittedAt(LocalDateTime.now(VIETNAM_ZONE));
        item.setUpdatedAt(LocalDateTime.now(VIETNAM_ZONE));
        itemRepository.save(item);

        report.setStatus("SUBMITTED");
        report.setSubmittedBy(actor);
        report.setSubmittedAt(LocalDateTime.now(VIETNAM_ZONE));
        report.setUpdatedAt(LocalDateTime.now(VIETNAM_ZONE));
        reportRepository.save(report);
        return toItemDTO(item);
    }

    @Transactional
    public InspectionReportDTO foremanAccept(UUID jobCardId, UUID reportId,
                                              Authentication authentication) {
        requireRole(authentication, "FOREMAN_QC", "ADMIN", "SYSTEM_ADMIN",
                "GENERAL_MANAGER", "MANAGER", "GM");
        JobCard card = jobCardRepository.findByIdForUpdate(jobCardId)
                .orElseThrow(() -> business(HttpStatus.NOT_FOUND, "JOB_CARD_NOT_FOUND",
                        "Không tìm thấy Job Card."));
        InspectionReport report = reportRepository.findByIdForUpdate(reportId)
                .orElseThrow(() -> business(HttpStatus.NOT_FOUND, "INSPECTION_REPORT_NOT_FOUND",
                        "Không tìm thấy báo cáo kiểm tra."));
        if (!report.getJobCardId().equals(jobCardId)) {
            throw business(HttpStatus.BAD_REQUEST, "INSPECTION_REPORT_JOB_CARD_MISMATCH",
                    "Báo cáo không thuộc Job Card này.");
        }
        if ("ACCEPTED".equals(report.getStatus())) {
            return toDTO(report, authentication);
        }
        List<InspectionReportItem> items = itemRepository.findByInspectionReportIdOrderBySystemGroupCodeAscItemNameAsc(reportId);
        if (items.isEmpty()) {
            throw business(HttpStatus.CONFLICT, "INSPECTION_REPORT_EMPTY",
                    "Báo cáo kiểm tra chưa có hạng mục.");
        }
        if (items.stream().anyMatch(item -> "NOT_CHECKED".equals(item.getStatus()))) {
            throw business(HttpStatus.CONFLICT, "INSPECTION_REPORT_INCOMPLETE",
                    "Tất cả hạng mục phải được kiểm tra trước khi nghiệm thu.");
        }
        UUID foremanId = actorPersonnelId(authentication);
        report.setStatus("ACCEPTED");
        report.setForemanAcceptedBy(foremanId);
        report.setForemanAcceptedAt(LocalDateTime.now(VIETNAM_ZONE));
        report.setUpdatedAt(LocalDateTime.now(VIETNAM_ZONE));
        List<JobTask> diagnosisTasks = jobTaskRepository.findByJobCardIdForUpdate(jobCardId).stream()
                .filter(task -> "DIAGNOSIS".equals(task.getTaskType()))
                .filter(task -> !"CANCELLED".equals(task.getStatus()))
                .filter(task -> !"FINISHED".equals(task.getStatus()))
                .toList();
        diagnosisTasks.forEach(task -> task.setStatus("FINISHED"));
        jobTaskRepository.saveAll(diagnosisTasks);
        return toDTO(reportRepository.save(report), authentication);
    }

    @Transactional
    public List<JobTask> generateRepairTasks(UUID jobCardId, UUID reportId,
                                             Authentication authentication) {
        requireRole(authentication, "FOREMAN_QC", "SERVICE_ADVISOR", "ADMIN", "SYSTEM_ADMIN",
                "GENERAL_MANAGER", "MANAGER", "GM");
        JobCard card = jobCardRepository.findByIdForUpdate(jobCardId)
                .orElseThrow(() -> business(HttpStatus.NOT_FOUND, "JOB_CARD_NOT_FOUND",
                        "Không tìm thấy Job Card."));
        InspectionReport report = reportRepository.findByIdForUpdate(reportId)
                .orElseThrow(() -> business(HttpStatus.NOT_FOUND, "INSPECTION_REPORT_NOT_FOUND",
                        "Không tìm thấy báo cáo kiểm tra."));
        if (!report.getJobCardId().equals(jobCardId)) {
            throw business(HttpStatus.BAD_REQUEST, "INSPECTION_REPORT_JOB_CARD_MISMATCH",
                    "Báo cáo không thuộc Job Card này.");
        }
        if (!"ACCEPTED".equals(report.getStatus())) {
            throw business(HttpStatus.CONFLICT, "INSPECTION_REPORT_NOT_ACCEPTED",
                    "Báo cáo phải được quản đốc nghiệm thu trước khi sinh task sửa chữa.");
        }
        List<JobTask> created = new ArrayList<>();
        for (InspectionReportItem item : itemRepository
                .findByInspectionReportIdOrderBySystemGroupCodeAscItemNameAsc(reportId)) {
            if (!"NEEDS_WORK".equals(item.getStatus())) continue;
            Optional<JobTask> existing = jobTaskRepository.findBySourceReportItemId(item.getId());
            if (existing.isPresent()) {
                created.add(existing.get());
                continue;
            }
            JobTask task = new JobTask();
            task.setId(UUID.randomUUID());
            task.setJobCardId(jobCardId);
            task.setTaskName(trimToNull(item.getFindings()) == null
                    ? "Sửa chữa phát hiện: " + item.getItemName()
                    : "Sửa chữa: " + trimToNull(item.getFindings()));
            task.setStandardLaborHours(BigDecimal.ZERO);
            task.setHourlyRate(BigDecimal.ZERO);
            task.setStatus("PENDING");
            task.setTaskType("REPAIR");
            task.setApprovalStatus("PENDING_APPROVAL");
            task.setApprovalOrigin("INSPECTION_FINDING");
            task.setSourceType("DIAGNOSIS_FINDING");
            task.setBillingParty("CUSTOMER");
            task.setSourceReportItemId(item.getId());
            task.setNotes(item.getFindings());
            created.add(jobTaskRepository.save(task));
        }
        return created;
    }

    private InspectionReportDTO toDTO(InspectionReport report, Authentication authentication) {
        List<InspectionReportItemDTO> items = itemRepository
                .findByInspectionReportIdOrderBySystemGroupCodeAscItemNameAsc(report.getId())
                .stream().map(this::toItemDTO).toList();
        JobCard card = jobCardRepository.findById(report.getJobCardId()).orElse(null);
        boolean editable = card != null
                && Set.of("INTAKE", "INSPECTING").contains(card.getStatus())
                && !"ACCEPTED".equals(report.getStatus());
        boolean technicianAssigned = !hasRole(authentication, "TECHNICIAN") || card != null
                && WorkshopPersonnelIdentity.findActive(authentication, "TECHNICIAN", personnelRepository)
                        .map(personnel -> Objects.equals(card.getLeadTechnicianId(), personnel.getId())
                                || Objects.equals(card.getHelperTechnicianId(), personnel.getId())
                                || items.stream().anyMatch(item -> Objects.equals(
                                        item.assignedTechnicianId(), personnel.getId())))
                        .orElse(false);
        return new InspectionReportDTO(
                report.getId(), report.getJobCardId(), report.getInspectionPackageCode(),
                report.getStatus(), report.getSubmittedBy(), report.getSubmittedAt(),
                report.getForemanAcceptedBy(), report.getForemanAcceptedAt(), items,
                editable && technicianAssigned && hasAnyRole(authentication,
                        "TECHNICIAN", "FOREMAN_QC", "SERVICE_ADVISOR", "ADMIN",
                        "SYSTEM_ADMIN", "GENERAL_MANAGER", "MANAGER", "GM"),
                !"ACCEPTED".equals(report.getStatus()) && hasAnyRole(authentication,
                        "FOREMAN_QC", "ADMIN", "SYSTEM_ADMIN", "GENERAL_MANAGER", "MANAGER", "GM"),
                "ACCEPTED".equals(report.getStatus()) && hasAnyRole(authentication,
                        "FOREMAN_QC", "SERVICE_ADVISOR", "ADMIN", "SYSTEM_ADMIN",
                        "GENERAL_MANAGER", "MANAGER", "GM"),
                hasAnyRole(authentication, "SERVICE_ADVISOR", "FOREMAN_QC"));
    }

    private void enforceReadScope(JobCard card, Authentication authentication) {
        if (!hasRole(authentication, "TECHNICIAN")) return;
        UUID technicianId = WorkshopPersonnelIdentity.findActive(
                        authentication, "TECHNICIAN", personnelRepository)
                .map(WorkshopPersonnel::getId)
                .orElseThrow(() -> business(HttpStatus.FORBIDDEN, "JOB_CARD_FORBIDDEN",
                        "Không xác định được kỹ thuật viên."));
        boolean assigned = Objects.equals(card.getLeadTechnicianId(), technicianId)
                || Objects.equals(card.getHelperTechnicianId(), technicianId)
                || jobTaskRepository.existsByJobCardIdAndTechnicianId(card.getId(), technicianId);
        if (!assigned) {
            throw business(HttpStatus.FORBIDDEN, "JOB_CARD_FORBIDDEN",
                    "Kỹ thuật viên không được phân công cho Job Card này.");
        }
    }

    private InspectionReportItemDTO toItemDTO(InspectionReportItem item) {
        return new InspectionReportItemDTO(
                item.getId(), item.getSystemGroupCode(), item.getItemCode(), item.getItemName(),
                item.getStatus(), item.getFindings(), item.getMeasurements(),
                item.getAssignedTechnicianId(), item.getSubmittedBy(), item.getSubmittedAt());
    }

    private List<String> readJsonList(String json) {
        if (json == null || json.isBlank()) return List.of();
        try {
            return objectMapper.readValue(json, new TypeReference<List<String>>() {});
        } catch (JsonProcessingException exception) {
            throw new BusinessException(HttpStatus.INTERNAL_SERVER_ERROR, "INSPECTION_DATA_INVALID",
                    "Dữ liệu nhóm kiểm tra đã lưu không hợp lệ.", exception);
        }
    }

    private String writeJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException exception) {
            throw business(HttpStatus.BAD_REQUEST, "INSPECTION_MEASUREMENTS_INVALID",
                    "Số đo kiểm tra không hợp lệ.");
        }
    }

    private UUID actorPersonnelId(Authentication authentication) {
        if (authentication == null) return null;
        Optional<WorkshopPersonnel> personnel =
                WorkshopPersonnelIdentity.findActive(authentication, personnelRepository);
        if (personnel.isPresent()) {
            return personnel.get().getId();
        }
        if (authentication.getPrincipal() instanceof org.springframework.security.oauth2.jwt.Jwt) {
            return null;
        }
        try {
            return UUID.fromString(authentication.getName());
        } catch (Exception exception) {
            return null;
        }
    }

    private void requireRole(Authentication authentication, String... roles) {
        if (authentication == null) throw forbidden();
        Set<String> allowed = new HashSet<>(Arrays.asList(roles));
        for (var authority : authentication.getAuthorities()) {
            String role = authority.getAuthority();
            if (role.startsWith("ROLE_")) role = role.substring(5);
            if (allowed.contains(role)) return;
        }
        throw forbidden();
    }

    private boolean hasAnyRole(Authentication authentication, String... roles) {
        if (authentication == null) return false;
        Set<String> allowed = new HashSet<>(Arrays.asList(roles));
        return authentication.getAuthorities().stream()
                .map(authority -> authority.getAuthority().startsWith("ROLE_")
                        ? authority.getAuthority().substring(5) : authority.getAuthority())
                .anyMatch(allowed::contains);
    }

    private boolean hasRole(Authentication authentication, String role) {
        if (authentication == null) return false;
        return authentication.getAuthorities().stream()
                .anyMatch(authority -> authority.getAuthority().equals("ROLE_" + role));
    }

    private BusinessException forbidden() {
        return new BusinessException(HttpStatus.FORBIDDEN, "INSPECTION_REPORT_FORBIDDEN",
                "Không có quyền thao tác báo cáo kiểm tra.");
    }

    private BusinessException business(HttpStatus status, String code, String message) {
        return new BusinessException(status, code, message);
    }

    private String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
