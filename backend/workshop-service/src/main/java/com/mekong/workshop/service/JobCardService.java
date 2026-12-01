package com.mekong.workshop.service;

import com.mekong.workshop.entity.Appointment;
import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.ServiceQuotation;
import com.mekong.workshop.entity.JobCardStatusHistory;
import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.dto.InvoiceDTO;
import com.mekong.workshop.dto.PartsReleaseRequest;
import com.mekong.workshop.dto.PartsIssueItemDTO;
import com.mekong.workshop.dto.PartsIssueRequest;
import com.mekong.workshop.dto.QuotationPart;
import com.mekong.workshop.dto.ServiceProgressEvent;
import com.mekong.workshop.dto.TaskProgressPayload;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.repository.AppointmentRepository;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.JobCardStatusHistoryRepository;
import com.mekong.workshop.repository.QcInspectionRepository;
import com.mekong.workshop.repository.ServiceQuotationRepository;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.RecallCampaignRepository;
import com.mekong.workshop.repository.RecallCampaignVinRepository;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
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

    @Transactional
    public JobCard create(JobCard jobCard) {
        return create(jobCard, "system");
    }

    @Transactional
    public JobCard create(JobCard jobCard, String changedBy) {
        validateVin(jobCard.getVin());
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
                            task.setStandardLaborHours(java.math.BigDecimal.ZERO);
                            task.setHourlyRate(java.math.BigDecimal.ZERO);
                            task.setStatus("PENDING");
                            jobTaskRepository.save(task);
                        }));
    }

    public JobCard createFromAppointment(UUID appointmentId, JobCard jobCard) {
        return createFromAppointment(appointmentId, jobCard, "system");
    }

    @Transactional
    public JobCard createFromAppointment(UUID appointmentId, JobCard jobCard, String changedBy) {
        Appointment appointment = appointmentRepository.findById(appointmentId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Appointment not found"));

        jobCard.setVin(appointment.getVin());
        jobCard.setCustomerId(appointment.getCustomerId());
        return create(jobCard, changedBy);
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
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Job card not found"));
    }

    public JobCard get(UUID id, UUID customerId) {
        JobCard jobCard = get(id);
        if (customerId == null || !customerId.equals(jobCard.getCustomerId())) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Job card not found");
        }
        return jobCard;
    }

    public JobCard updateStatus(UUID id, String status) {
        return updateStatus(id, status, "system");
    }

    @Transactional
    public JobCard updateStatus(UUID id, String status, String changedBy) {
        JobCard jobCard = get(id);
        if (status == null || status.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Status is required");
        }
        String normalizedStatus = status.toUpperCase(java.util.Locale.ROOT);
        if (!List.of("INTAKE", "QUOTED", "CUSTOMER_APPROVED", "IN_PROGRESS", "QC_PENDING",
                "QC_PASSED", "PAYMENT_PENDING", "COMPLETED", "CLOSED", "CANCELLED").contains(normalizedStatus)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Invalid job card status: " + status);
        }
        validateTransition(jobCard.getStatus(), normalizedStatus);
        if ("COMPLETED".equals(normalizedStatus)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Use the handover endpoint to complete a payment-pending job card");
        }
        if (List.of("QC_PASSED", "PAYMENT_PENDING", "COMPLETED").contains(normalizedStatus)) {
            List<com.mekong.workshop.entity.QcInspection> inspections =
                    qcInspectionRepository.findByJobCardIdOrderByInspectedAtDescIdDesc(id);
            if (inspections.isEmpty() || !"PASSED".equals(inspections.get(0).getResult())) {
                throw new ResponseStatusException(HttpStatus.CONFLICT,
                        "Job card cannot reach " + normalizedStatus
                                + " unless the latest QC inspection passed");
            }
        }
        if ("QC_PENDING".equals(normalizedStatus)) {
            List<JobTask> tasks = jobTaskRepository.findByJobCardId(id);
            if (tasks.isEmpty() || tasks.stream().anyMatch(task -> !"FINISHED".equals(task.getStatus()))) {
                throw new ResponseStatusException(HttpStatus.CONFLICT,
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
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Approved quotation contains an invalid parts list", exception);
        }
    }

    @Transactional
    public JobCard cancel(UUID id, String reason, String changedBy) {
        JobCard jobCard = get(id);
        if (List.of("COMPLETED", "CLOSED", "CANCELLED").contains(jobCard.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Job card cannot be cancelled from status " + jobCard.getStatus());
        }
        ServiceQuotation approvedQuotation = serviceQuotationRepository
                .findByJobCardIdAndStatus(id, "APPROVED").stream()
                .max(Comparator.comparing(
                        ServiceQuotation::getCustomerApprovedAt,
                        Comparator.nullsFirst(Comparator.naturalOrder())))
                .orElse(null);
        if (approvedQuotation != null && hasReservedPartItems(approvedQuotation)) {
            partsClient.releaseParts(id, new PartsReleaseRequest(
                    approvedQuotation.getId(),
                    approvedQuotation.getQuotationVersion(),
                    "JOB_CARD_CANCELLED",
                    reason == null || reason.isBlank() ? "Job card cancelled" : reason.trim()));
        }
        jobCard.setStatus("CANCELLED");
        jobCard.setCancelledReason(reason == null || reason.isBlank()
                ? "Cancelled by workshop staff" : reason.trim());
        jobCard.setEndTime(LocalDateTime.now(VIETNAM_ZONE));
        JobCard saved = jobCardRepository.save(jobCard);
        recordStatus(saved, "CANCELLED", changedBy);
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
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Job card can be handed over only from PAYMENT_PENDING");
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
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.BAD_REQUEST, "Checkout requires a customer-approved quotation"));

        if ("PAYMENT_PENDING".equals(jobCard.getStatus()) || "COMPLETED".equals(jobCard.getStatus())) {
            return createInvoiceDto(jobCard, approvedQuotation);
        }

        List<com.mekong.workshop.entity.QcInspection> inspections =
                qcInspectionRepository.findByJobCardIdOrderByInspectedAtDescIdDesc(id);
        if (inspections.isEmpty() || !"PASSED".equals(inspections.get(0).getResult())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Checkout requires the latest QC inspection to have PASSED");
        }

        if (!"QC_PASSED".equals(jobCard.getStatus())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Job card must be QC_PASSED before checkout");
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
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Invalid job card transition from " + current + " to " + next);
        }
    }

    private void validateVin(String vin) {
        if (vin == null || vin.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "VIN is required");
        }
        if (vin.length() != 17) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "VIN must contain exactly 17 characters");
        }
        if (!customerVehicleRepository.existsById(vin)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "VIN not found in workshop customer vehicles");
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
