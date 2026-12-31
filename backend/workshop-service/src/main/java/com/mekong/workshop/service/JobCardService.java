package com.mekong.workshop.service;

import com.mekong.workshop.entity.Appointment;
import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.ServiceQuotation;
import com.mekong.workshop.entity.JobCardStatusHistory;
import com.mekong.workshop.entity.JobCardChangeLog;
import com.mekong.workshop.entity.JobCardIntakePhoto;
import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.entity.Reception;
import com.mekong.workshop.entity.ReceptionIntakePhoto;
import com.mekong.workshop.entity.ServiceRequestItem;
import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.entity.WarrantyClaim;
import com.mekong.workshop.entity.RecallCampaignVin;
import com.mekong.workshop.entity.MaintenancePackage;
import com.mekong.workshop.entity.MaintenancePackageOperation;
import com.mekong.workshop.entity.ServiceOperation;
import com.mekong.workshop.dto.InvoiceDTO;
import com.mekong.workshop.dto.PartsBackorderCancelRequest;
import com.mekong.workshop.dto.PartsBackorderCancelResponse;
import com.mekong.workshop.dto.PartsBackorderHoldReleaseRequest;
import com.mekong.workshop.dto.PartsBackorderItemResponse;
import com.mekong.workshop.dto.PartsBackorderResponse;
import com.mekong.workshop.dto.PartsCatalogItemDTO;
import com.mekong.workshop.dto.PartsJobCardItemResponse;
import com.mekong.workshop.dto.PartsReleaseRequest;
import com.mekong.workshop.dto.PartsReservationItemDTO;
import com.mekong.workshop.dto.PartsReservationRequest;
import com.mekong.workshop.dto.PartsIssueItemDTO;
import com.mekong.workshop.dto.PartsIssueRequest;
import com.mekong.workshop.dto.PolicyPartsRequest;
import com.mekong.workshop.dto.QuotationPart;
import com.mekong.workshop.dto.ServiceProgressEvent;
import com.mekong.workshop.dto.TaskProgressPayload;
import com.mekong.workshop.dto.JobCardIntakeResult;
import com.mekong.workshop.dto.JobCardDispatchRequest;
import com.mekong.workshop.dto.JobCardDispatchResponse;
import com.mekong.workshop.dto.JobCardUpdateRequest;
import com.mekong.workshop.dto.JobCardFromReceptionRequest;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.repository.AppointmentRepository;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.JobCardStatusHistoryRepository;
import com.mekong.workshop.repository.JobCardChangeLogRepository;
import com.mekong.workshop.repository.JobCardIntakePhotoRepository;
import com.mekong.workshop.repository.QcInspectionRepository;
import com.mekong.workshop.repository.ServiceQuotationRepository;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.ReceptionRepository;
import com.mekong.workshop.repository.ReceptionIntakePhotoRepository;
import com.mekong.workshop.repository.ServiceRequestItemRepository;
import com.mekong.workshop.repository.MaintenancePackageRepository;
import com.mekong.workshop.repository.MaintenancePackageOperationRepository;
import com.mekong.workshop.repository.ServiceOperationRepository;
import com.mekong.workshop.repository.RecallCampaignRepository;
import com.mekong.workshop.repository.RecallCampaignVinRepository;
import com.mekong.workshop.repository.WarrantyClaimRepository;
import com.mekong.workshop.repository.WarrantyPolicyRepository;
import com.mekong.workshop.repository.WorkshopPersonnelRepository;
import com.mekong.workshop.repository.ServiceBayRepository;
import com.mekong.workshop.entity.WorkshopPersonnel;
import com.mekong.workshop.entity.ServiceBay;
import com.mekong.workshop.util.WorkshopPersonnelIdentity;
import com.mekong.workshop.util.JobCardQuotationPolicy;
import com.mekong.workshop.util.QuotationLineEligibility;
import com.mekong.workshop.util.VehicleModelCodes;
import com.mekong.workshop.dto.InspectionPackageQuoteRequest;
import com.mekong.workshop.dto.InspectionPackageQuoteResponse;
import com.mekong.workshop.dto.InspectionSelectionRequest;
import com.mekong.workshop.entity.InspectionGroup;
import com.mekong.workshop.exception.BusinessException;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.beans.factory.annotation.Autowired;

import java.text.Normalizer;
import java.time.LocalDateTime;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

@Service
public class JobCardService {
    private static final List<String> LIST_ACTIVE_STATUSES = List.of(
            "DRAFT", "INTAKE", "INSPECTING", "QUOTED", "CUSTOMER_APPROVED",
            "IN_PROGRESS", "WAITING_PARTS", "QC_PENDING", "QC_PASSED", "PAYMENT_PENDING");
    private static final int LIST_RECENT_DAYS = 30;
    private static final ZoneId VIETNAM_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final Pattern COMBINING_DIACRITICAL_MARKS = Pattern.compile("\\p{M}+");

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
    private ReceptionIntakePhotoRepository receptionIntakePhotoRepository;
    private JobCardIntakePhotoRepository jobCardIntakePhotoRepository;
    private MinioStorageService minioStorageService;
    private ServiceRequestItemRepository serviceRequestItemRepository;
    private JobCardChangeLogRepository changeLogRepository;
    private ServiceBayRepository serviceBayRepository;
    private MaintenancePackageRepository maintenancePackageRepository;
    private MaintenancePackageOperationRepository maintenancePackageOperationRepository;
    private ServiceOperationRepository serviceOperationRepository;
    private InspectionCatalogService inspectionCatalogService;
    private WarrantyClaimRepository warrantyClaimRepository;
    private WarrantyPolicyRepository warrantyPolicyRepository;
    private com.mekong.workshop.repository.InspectionReportRepository inspectionReportRepository;
    private com.mekong.workshop.repository.InspectionReportItemRepository inspectionReportItemRepository;
    private InspectionReportService inspectionReportService;
    private FinancePaymentVerifier financePaymentVerifier;
    private com.mekong.workshop.repository.MaintenancePackageModelPriceRepository maintenancePackageModelPriceRepository;
    private com.mekong.workshop.repository.PreDeliveryPartsLinkRepository preDeliveryPartsLinkRepository;
    private java.math.BigDecimal inspectionTaxRate = new java.math.BigDecimal("0.10");
    private static final List<String> TERMINAL_JOB_CARD_STATUSES =
            List.of("COMPLETED", "CLOSED", "CANCELLED", "INSPECTION_COMPLETED");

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
    public void setWarrantyClaimRepository(WarrantyClaimRepository repository) {
        this.warrantyClaimRepository = repository;
    }

    @Autowired
    public void setWarrantyPolicyRepository(WarrantyPolicyRepository repository) {
        this.warrantyPolicyRepository = repository;
    }

    @Autowired
    public void setInspectionReportRepository(
            com.mekong.workshop.repository.InspectionReportRepository repository) {
        this.inspectionReportRepository = repository;
    }

    @Autowired
    public void setInspectionReportItemRepository(
            com.mekong.workshop.repository.InspectionReportItemRepository repository) {
        this.inspectionReportItemRepository = repository;
    }

    @Autowired
    public void setInspectionReportService(InspectionReportService service) {
        this.inspectionReportService = service;
    }

    @Autowired
    public void setFinancePaymentVerifier(FinancePaymentVerifier verifier) {
        this.financePaymentVerifier = verifier;
    }

    @Autowired(required = false)
    public void setMaintenancePackageModelPriceRepository(
            com.mekong.workshop.repository.MaintenancePackageModelPriceRepository repository) {
        this.maintenancePackageModelPriceRepository = repository;
    }

    @Autowired(required = false)
    public void setPreDeliveryPartsLinkRepository(
            com.mekong.workshop.repository.PreDeliveryPartsLinkRepository repository) {
        this.preDeliveryPartsLinkRepository = repository;
    }

    @org.springframework.beans.factory.annotation.Value("${workshop.inspection.tax-rate:0.10}")
    public void setInspectionTaxRate(java.math.BigDecimal inspectionTaxRate) {
        if (inspectionTaxRate != null
                && inspectionTaxRate.signum() >= 0
                && inspectionTaxRate.compareTo(java.math.BigDecimal.ONE) <= 0) {
            this.inspectionTaxRate = inspectionTaxRate.setScale(2, java.math.RoundingMode.HALF_UP);
        }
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
    public void setIntakePhotoDependencies(
            ReceptionIntakePhotoRepository receptionIntakePhotoRepository,
            JobCardIntakePhotoRepository jobCardIntakePhotoRepository,
            MinioStorageService minioStorageService) {
        this.receptionIntakePhotoRepository = receptionIntakePhotoRepository;
        this.jobCardIntakePhotoRepository = jobCardIntakePhotoRepository;
        this.minioStorageService = minioStorageService;
    }

    @Autowired
    public void setServiceRequestItemRepository(ServiceRequestItemRepository repository) {
        this.serviceRequestItemRepository = repository;
    }

    @Autowired
    public void setChangeLogRepository(JobCardChangeLogRepository repository) {
        this.changeLogRepository = repository;
    }

    @Autowired
    public void setServiceBayRepository(ServiceBayRepository repository) {
        this.serviceBayRepository = repository;
    }

    @Autowired
    public void setServiceCatalogDependencies(
            MaintenancePackageRepository packageRepository,
            MaintenancePackageOperationRepository packageOperationRepository,
            ServiceOperationRepository operationRepository,
            InspectionCatalogService catalogService) {
        this.maintenancePackageRepository = packageRepository;
        this.maintenancePackageOperationRepository = packageOperationRepository;
        this.serviceOperationRepository = operationRepository;
        this.inspectionCatalogService = catalogService;
    }

    @Transactional
    public JobCard create(JobCard jobCard) {
        return create(jobCard, "system");
    }

    @Transactional
    public JobCard create(JobCard jobCard, String changedBy) {
        return createWithStatus(jobCard, changedBy, "INTAKE", null);
    }

    @Transactional
    public JobCard createDraft(JobCard jobCard, String changedBy) {
        return createWithStatus(jobCard, changedBy, "DRAFT", null);
    }

    private JobCard createWithStatus(
            JobCard jobCard, String changedBy, String initialStatus, Authentication authentication) {
        jobCard.setVin(validateVin(jobCard.getVin()));
        CustomerVehicle vehicle = customerVehicleRepository.findByVinForUpdate(jobCard.getVin())
                .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND, "VEHICLE_NOT_FOUND",
                        "Không tìm thấy xe trong dữ liệu xưởng."));
        validateAndSyncIntakeOdometer(jobCard, jobCard.getIntakeOdometer(), vehicle);
        jobCardRepository.findFirstByVinAndStatusNotInOrderByCreatedAtDesc(
                        jobCard.getVin(), TERMINAL_JOB_CARD_STATUSES)
                .ifPresent(existing -> {
                    throw openJobCardExists(existing);
                });
        if (jobCard.getJobCardNumber() == null || jobCard.getJobCardNumber().isBlank()) {
            jobCard.setJobCardNumber("JC-" + LocalDateTime.now(VIETNAM_ZONE).format(DateTimeFormatter.BASIC_ISO_DATE)
                    + "-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase());
        }
        jobCard.setStatus(initialStatus);
        if (jobCard.getServiceType() == null || jobCard.getServiceType().isBlank()) {
            jobCard.setServiceType("GENERAL_REPAIR");
        } else {
            String normalizedServiceType = com.mekong.workshop.util.WorkshopServiceTypes
                    .normalizeJobCardServiceType(jobCard.getServiceType());
            if (normalizedServiceType == null) {
                throw new BusinessException(HttpStatus.BAD_REQUEST, "INVALID_SERVICE_TYPE",
                        "Loại dịch vụ của phiếu sửa chữa không hợp lệ.");
            }
            jobCard.setServiceType(normalizedServiceType);
        }
        if (jobCard.getCreatedAt() == null) {
            jobCard.setCreatedAt(LocalDateTime.now(VIETNAM_ZONE));
        }
        if ("DRAFT".equals(initialStatus)) {
            jobCard.setStartTime(null);
        } else if (jobCard.getStartTime() == null) {
            jobCard.setStartTime(LocalDateTime.now(VIETNAM_ZONE));
        }
        if (jobCard.getIntakeImages() == null) {
            jobCard.setIntakeImages("[]");
        }
        PolicyLinks policyLinks = "DRAFT".equals(initialStatus)
                ? new PolicyLinks(null, null)
                : resolvePolicyLinks(jobCard, vehicle, authentication);
        JobCard saved = jobCardRepository.save(jobCard);
        if (policyLinks.warrantyClaim() != null) {
            WarrantyClaim claim = policyLinks.warrantyClaim();
            if (claim.getJobCardId() != null && !claim.getJobCardId().equals(saved.getId())) {
                throw new BusinessException(HttpStatus.CONFLICT, "WARRANTY_CLAIM_ALREADY_LINKED",
                        "Hồ sơ bảo hành đã được liên kết với Job Card khác.");
            }
            claim.setJobCardId(saved.getId());
            warrantyClaimRepository.save(claim);
        }
        recordStatus(saved, saved.getStatus(), changedBy);
        if (Boolean.TRUE.equals(jobCard.getWarrantyOverride())) {
            recordChange(saved, null, "WARRANTY_POLICY_OVERRIDE", "warranty_eligibility",
                    "INELIGIBLE", "OVERRIDDEN", jobCard.getWarrantyOverrideReason(), changedBy);
        }
        if (policyLinks.recallCampaignVin() != null || policyLinks.warrantyClaim() != null) {
            createPolicyTasks(saved, policyLinks, changedBy);
        }
        return saved;
    }

    private PolicyLinks resolvePolicyLinks(
            JobCard jobCard, CustomerVehicle vehicle, Authentication authentication) {
        String serviceType = jobCard.getServiceType() == null
                ? "" : jobCard.getServiceType().trim().toUpperCase(java.util.Locale.ROOT);
        String billingMode = jobCard.getBillingMode() == null || jobCard.getBillingMode().isBlank()
                ? "CUSTOMER_PAY" : jobCard.getBillingMode().trim().toUpperCase(java.util.Locale.ROOT);

        WarrantyClaim claim = null;
        boolean warrantyRequested = "WARRANTY_CLAIM".equals(serviceType)
                || "WARRANTY_ONLY".equals(billingMode) || jobCard.getWarrantyClaimId() != null;
        if (warrantyRequested) {
            if (warrantyClaimRepository == null) {
                throw new IllegalStateException("Warranty claim dependency is not configured");
            }
            if (jobCard.getWarrantyClaimId() != null) {
                claim = warrantyClaimRepository.findByIdForUpdate(jobCard.getWarrantyClaimId())
                        .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND,
                                "WARRANTY_CLAIM_NOT_FOUND", "Không tìm thấy hồ sơ bảo hành."));
            } else {
                claim = warrantyClaimRepository.findOpenByVinForUpdate(
                                jobCard.getVin(), List.of("SUBMITTED", "OPEN", "PENDING_APPROVAL", "APPROVED"))
                        .stream().findFirst()
                        .orElseThrow(() -> new BusinessException(HttpStatus.UNPROCESSABLE_ENTITY,
                                "WARRANTY_CLAIM_REQUIRED",
                                "Cần có hồ sơ bảo hành đang mở cho VIN trước khi tạo Job Card."));
            }
            if (!jobCard.getVin().equalsIgnoreCase(claim.getVin())) {
                throw new BusinessException(HttpStatus.UNPROCESSABLE_ENTITY, "WARRANTY_CLAIM_VIN_MISMATCH",
                        "Hồ sơ bảo hành không thuộc VIN của Job Card.");
            }
            if (Set.of("REJECTED", "COMPLETED", "CLOSED", "CANCELLED")
                    .contains(normalizeValue(claim.getStatus()))) {
                throw new BusinessException(HttpStatus.CONFLICT, "WARRANTY_CLAIM_INVALID_STATE",
                        "Hồ sơ bảo hành không còn ở trạng thái mở.");
            }
            boolean overrideRequested = Boolean.TRUE.equals(jobCard.getWarrantyOverride());
            boolean overrideAllowed = overrideRequested && hasAnyRole(authentication,
                    Set.of("ROLE_MANAGER", "ROLE_GM", "ROLE_ADMIN", "ROLE_SERVICE_MANAGER",
                            "ROLE_SYSTEM_ADMIN", "ROLE_GENERAL_MANAGER"));
            if (overrideRequested && !overrideAllowed) {
                throw new BusinessException(HttpStatus.FORBIDDEN, "WARRANTY_OVERRIDE_FORBIDDEN",
                        "Chỉ quản lý mới được ghi đè điều kiện bảo hành.");
            }
            if (overrideRequested && (jobCard.getWarrantyOverrideReason() == null
                    || jobCard.getWarrantyOverrideReason().isBlank())) {
                throw new BusinessException(HttpStatus.BAD_REQUEST, "WARRANTY_OVERRIDE_REASON_REQUIRED",
                        "Cần ghi lý do khi quản lý ghi đè điều kiện bảo hành.");
            }
            if (!overrideAllowed) {
                validateWarrantyEligibility(vehicle);
            }
            if (claim.getJobCardId() != null) {
                throw new BusinessException(HttpStatus.CONFLICT, "WARRANTY_CLAIM_ALREADY_LINKED",
                        "Hồ sơ bảo hành đã được liên kết với Job Card khác.");
            }
            jobCard.setWarrantyClaimId(claim.getId());
        } else if (Boolean.TRUE.equals(jobCard.getWarrantyOverride())) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "WARRANTY_OVERRIDE_NOT_APPLICABLE",
                    "Không thể ghi đè bảo hành cho Job Card không thuộc diện bảo hành.");
        }

        RecallCampaignVin campaignVin = null;
        boolean recallRequired = "RECALL_SERVICE".equals(serviceType) || "RECALL".equals(serviceType)
                || "RECALL_ONLY".equals(billingMode) || jobCard.getRecallCampaignVinId() != null
                || jobCard.getRecallCampaignId() != null;
        if (jobCard.getRecallCampaignVinId() != null) {
            if (recallCampaignVinRepository == null) {
                throw new IllegalStateException("Recall campaign VIN dependency is not configured");
            }
            campaignVin = recallCampaignVinRepository.findByIdForUpdate(jobCard.getRecallCampaignVinId())
                    .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND, "RECALL_VIN_NOT_FOUND",
                            "Không tìm thấy VIN trong chiến dịch triệu hồi."));
            if (jobCard.getRecallCampaignId() != null
                    && !jobCard.getRecallCampaignId().equals(campaignVin.getCampaignId())) {
                throw new BusinessException(HttpStatus.UNPROCESSABLE_ENTITY, "RECALL_CAMPAIGN_VIN_MISMATCH",
                        "VIN triệu hồi không thuộc chiến dịch đã chọn.");
            }
        } else if (jobCard.getRecallCampaignId() != null) {
            throw new BusinessException(HttpStatus.UNPROCESSABLE_ENTITY, "RECALL_VIN_REQUIRED",
                    "Cần chọn VIN thuộc chiến dịch triệu hồi.");
        } else if (recallCampaignRepository != null && recallCampaignVinRepository != null) {
            List<UUID> activeCampaignIds = recallCampaignRepository.findByStatus("ACTIVE").stream()
                    .map(com.mekong.workshop.entity.RecallCampaignEntity::getId).toList();
            if (!activeCampaignIds.isEmpty()) {
                campaignVin = recallCampaignVinRepository
                        .findByVinAndResolvedFalseAndCampaignIdIn(jobCard.getVin(), activeCampaignIds)
                        .stream().findFirst().orElse(null);
            }
        }

        if (campaignVin != null) {
            if (!jobCard.getVin().equalsIgnoreCase(campaignVin.getVin()) || campaignVin.isResolved()) {
                throw new BusinessException(HttpStatus.UNPROCESSABLE_ENTITY, "RECALL_CAMPAIGN_VIN_INVALID",
                        "VIN không thuộc chiến dịch đang xử lý hoặc đã hoàn tất triệu hồi.");
            }
            com.mekong.workshop.entity.RecallCampaignEntity campaign = recallCampaignRepository
                    .findById(campaignVin.getCampaignId())
                    .filter(candidate -> "ACTIVE".equalsIgnoreCase(candidate.getStatus()))
                    .orElseThrow(() -> new BusinessException(HttpStatus.UNPROCESSABLE_ENTITY,
                            "RECALL_CAMPAIGN_INACTIVE", "Chiến dịch triệu hồi không còn hoạt động."));
            jobCard.setRecallCampaignId(campaign.getId());
            jobCard.setRecallCampaignVinId(campaignVin.getId());
        } else if (recallRequired) {
            throw new BusinessException(HttpStatus.UNPROCESSABLE_ENTITY, "RECALL_CAMPAIGN_REQUIRED",
                    "Cần liên kết Job Card với VIN thuộc một chiến dịch triệu hồi đang hoạt động.");
        }

        boolean hasWarranty = claim != null;
        boolean hasRecall = campaignVin != null;
        if (hasWarranty && hasRecall) {
            billingMode = "MIXED";
        } else if ("WARRANTY_CLAIM".equals(serviceType) && "CUSTOMER_PAY".equals(billingMode)) {
            billingMode = "WARRANTY_ONLY";
        } else if (("RECALL_SERVICE".equals(serviceType) || "RECALL".equals(serviceType))
                && "CUSTOMER_PAY".equals(billingMode)) {
            billingMode = "RECALL_ONLY";
        } else if ((hasWarranty || hasRecall) && "CUSTOMER_PAY".equals(billingMode)) {
            billingMode = "MIXED";
        }
        if (!Set.of("CUSTOMER_PAY", "WARRANTY_ONLY", "RECALL_ONLY", "MIXED").contains(billingMode)) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "BILLING_MODE_INVALID",
                    "billingMode không hợp lệ.");
        }
        if ("WARRANTY_ONLY".equals(billingMode) && !hasWarranty) {
            throw new BusinessException(HttpStatus.UNPROCESSABLE_ENTITY, "WARRANTY_CLAIM_REQUIRED",
                    "WARRANTY_ONLY cần hồ sơ bảo hành hợp lệ.");
        }
        if ("RECALL_ONLY".equals(billingMode) && !hasRecall) {
            throw new BusinessException(HttpStatus.UNPROCESSABLE_ENTITY, "RECALL_CAMPAIGN_REQUIRED",
                    "RECALL_ONLY cần liên kết chiến dịch triệu hồi hợp lệ.");
        }
        if ("CUSTOMER_PAY".equals(billingMode) && (hasWarranty || hasRecall)) {
            billingMode = "MIXED";
        }
        jobCard.setBillingMode(billingMode);
        return new PolicyLinks(claim, campaignVin);
    }

    private void validateWarrantyEligibility(CustomerVehicle vehicle) {
        String normalizedModel = VehicleModelCodes.normalize(vehicle.getModelCode());
        com.mekong.workshop.entity.WarrantyPolicy policy =
                normalizedModel == null || warrantyPolicyRepository == null ? null
                        : warrantyPolicyRepository.findByModelCodeIgnoreCaseAndActiveTrue(normalizedModel)
                                .orElse(null);
        com.mekong.workshop.dto.WarrantyPolicyResponseDTO summary =
                WarrantyPolicySummaryService.summarize(vehicle, policy);
        if ("WARRANTY_NOT_CONFIGURED".equals(summary.reason())
                || "WARRANTY_EXPIRED".equals(summary.reason())) {
            throw new BusinessException(HttpStatus.UNPROCESSABLE_ENTITY, "WARRANTY_EXPIRED",
                    "Thời hạn bảo hành của xe đã hết.");
        }
        if ("CURRENT_MILEAGE_UNAVAILABLE".equals(summary.reason())) {
            throw new BusinessException(HttpStatus.UNPROCESSABLE_ENTITY, "CURRENT_MILEAGE_REQUIRED",
                    "Cần có số km hiện tại để xác nhận điều kiện bảo hành.");
        }
        if ("WARRANTY_KM_EXCEEDED".equals(summary.reason())) {
            throw new BusinessException(HttpStatus.UNPROCESSABLE_ENTITY, "WARRANTY_KM_EXCEEDED",
                    "Số km hiện tại đã vượt quá giới hạn bảo hành.");
        }
    }

    private void createPolicyTasks(JobCard jobCard, PolicyLinks links, String changedBy) {
        if (jobTaskRepository == null) {
            return;
        }
        if (links.warrantyClaim() != null) {
            String description = links.warrantyClaim().getIssueDescription();
            String taskName = description == null || description.isBlank()
                    ? "Hạng mục bảo hành" : "Bảo hành: " + description.trim();
            if (!jobTaskRepository.existsByJobCardIdAndTaskName(jobCard.getId(), taskName)) {
                JobTask warrantyTask = new JobTask();
                warrantyTask.setJobCardId(jobCard.getId());
                warrantyTask.setTaskName(taskName);
                warrantyTask.setTaskType("REPAIR");
                warrantyTask.setBillingParty("WARRANTY");
                warrantyTask.setApprovalStatus("NOT_REQUIRED");
                warrantyTask.setApprovalOrigin("IN_PACKAGE");
                warrantyTask.setSourceType("RECEPTION_REQUEST");
                warrantyTask.setNotes(description);
                warrantyTask.setStandardLaborHours(java.math.BigDecimal.ZERO);
                warrantyTask.setHourlyRate(java.math.BigDecimal.ZERO);
                warrantyTask.setStatus("PENDING");
                warrantyTask.setUpdatedAt(OffsetDateTime.now(VIETNAM_ZONE));
                JobTask saved = jobTaskRepository.save(warrantyTask);
                recordChange(jobCard, saved, "POLICY_TASK_CREATED", "billing_party", null, "WARRANTY",
                        "Tạo hạng mục bảo hành không tính phí khách hàng.", changedBy);
            }
        }
        if (links.recallCampaignVin() != null) {
            com.mekong.workshop.entity.RecallCampaignEntity campaign = recallCampaignRepository
                    .findById(links.recallCampaignVin().getCampaignId())
                    .orElseThrow(() -> new BusinessException(HttpStatus.UNPROCESSABLE_ENTITY,
                            "RECALL_CAMPAIGN_NOT_FOUND", "Không tìm thấy chiến dịch triệu hồi."));
            if (!jobTaskRepository.existsByJobCardIdAndTaskName(jobCard.getId(), campaign.getDefaultTaskName())) {
                JobTask task = new JobTask();
                task.setJobCardId(jobCard.getId());
                task.setTaskName(campaign.getDefaultTaskName());
                task.setTaskType("RECALL");
                task.setBillingParty("RECALL");
                task.setApprovalStatus("NOT_REQUIRED");
                task.setApprovalOrigin("IN_PACKAGE");
                task.setSourceType("RECEPTION_REQUEST");
                task.setStandardLaborHours(campaign.getLaborHours() == null
                        ? java.math.BigDecimal.ZERO : campaign.getLaborHours());
                task.setHourlyRate(java.math.BigDecimal.ZERO);
                task.setStatus("PENDING");
                task.setUpdatedAt(OffsetDateTime.now(VIETNAM_ZONE));
                JobTask saved = jobTaskRepository.save(task);
                recordChange(jobCard, saved, "POLICY_TASK_CREATED", "billing_party", null, "RECALL",
                        "Tạo hạng mục triệu hồi không tính phí khách hàng.", changedBy);
            }
        }
    }

    private String normalizeValue(String value) {
        return value == null ? "" : value.trim().toUpperCase(java.util.Locale.ROOT);
    }

    private record PolicyLinks(WarrantyClaim warrantyClaim, RecallCampaignVin recallCampaignVin) {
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
        return createFromAppointmentResult(appointmentId, jobCard, changedBy, null);
    }

    @Transactional
    public JobCardIntakeResult createFromAppointmentResult(
            UUID appointmentId, JobCard jobCard, Authentication authentication) {
        return createFromAppointmentResult(
                appointmentId, jobCard, authentication == null ? null : authentication.getName(), authentication);
    }

    private JobCardIntakeResult createFromAppointmentResult(
            UUID appointmentId, JobCard jobCard, String changedBy, Authentication authentication) {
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
        List<ReceptionIntakePhoto> receptionPhotos = List.of();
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
            receptionPhotos = loadReceptionIntakePhotos(reception.getId());
            if (!receptionPhotos.isEmpty()) {
                jobCard.setIntakeImages(serializeIntakeImageUrls(receptionPhotos, jobCard.getIntakeImages()));
            }
        }
        validateFuelLevel(jobCard.getFuelLevel());
        jobCard.setServiceAdvisorId(resolveIntakeServiceAdvisor(
                jobCard.getServiceAdvisorId(), changedBy, reception, authentication));
        validateForeman(jobCard.getForemanId());
        jobCard.setAppointmentId(appointmentId);
        jobCard.setVin(appointment.getVin());
        jobCard.setCustomerId(appointment.getCustomerId());
        jobCard.setServiceType(toJobCardServiceType(appointment.getServiceType()));
        jobCard.setInitialSymptoms(appendAppointmentNote(
                jobCard.getInitialSymptoms(), appointment.getNote()));
        InspectionSelection selection = reception == null
                ? inspectionSelection(appointment.getInspectionPackageCode(), appointment.getInspectionSystemCodes())
                : inspectionSelection(reception);
        if (selection != null) {
            applyInspectionSelection(jobCard, selection);
        }
        jobCard.setHandedOffAt(LocalDateTime.now(VIETNAM_ZONE));
        jobCard.setHandedOffBy(resolveHandedOffBy(changedBy, jobCard.getServiceAdvisorId(), authentication));
        JobCard saved = createWithStatus(jobCard, changedBy, "INTAKE", authentication);
        if (reception != null) {
            copyReceptionIntakePhotos(saved.getId(), receptionPhotos);
            createTasksFromReception(saved, reception, saved.getServiceType(), changedBy);
            recordChange(saved, null, "CREATED_FROM_RECEPTION", "reception_id", null,
                    reception.getId().toString(), "Gắn Reception khi tạo Job Card từ lịch hẹn.", changedBy);
        } else if (saved.getInspectionPackageCode() != null && inspectionCatalogService != null) {
            createInspectionGroupTasks(saved, null, changedBy);
        }
        return new JobCardIntakeResult(saved, true);
    }

    @Transactional
    public JobCardIntakeResult createFromReception(
            UUID receptionId, UUID foremanId, String changedBy) {
        return createFromReception(receptionId,
                new JobCardFromReceptionRequest(foremanId, null), changedBy, null);
    }

    @Transactional
    public JobCardIntakeResult createFromReception(
            UUID receptionId, JobCardFromReceptionRequest request, Authentication authentication) {
        return createFromReception(receptionId, request,
                authentication == null ? null : authentication.getName(), authentication);
    }

    private JobCardIntakeResult createFromReception(
            UUID receptionId, JobCardFromReceptionRequest request,
            String changedBy, Authentication authentication) {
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
                        receptionId, TERMINAL_JOB_CARD_STATUSES)
                .orElse(null);
        if (existing != null) {
            throw openJobCardExists(existing);
        }

        customerVehicleRepository.findByVinForUpdate(reception.getVin())
                .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND, "VEHICLE_NOT_FOUND",
                        "Không tìm thấy xe của phiếu tiếp nhận."));
        JobCard openByVin = jobCardRepository
                .findFirstByVinAndStatusNotInOrderByCreatedAtDesc(
                        reception.getVin(), TERMINAL_JOB_CARD_STATUSES)
                .orElse(null);
        if (openByVin != null) {
            throw openJobCardExists(openByVin);
        }
        List<ServiceRequestItem> requestItems =
                serviceRequestItemRepository.findByReceptionIdOrderByCreatedAtAscIdAsc(receptionId);
        String serviceType = resolveReceptionServiceType(reception, requestItems);
        if (request != null && request.serviceType() != null && !request.serviceType().isBlank()) {
            String requestedServiceType = com.mekong.workshop.util.WorkshopServiceTypes
                    .normalizeJobCardServiceType(request.serviceType());
            if (requestedServiceType == null) {
                throw new BusinessException(HttpStatus.BAD_REQUEST, "INVALID_SERVICE_TYPE",
                        "Loại dịch vụ của phiếu sửa chữa không hợp lệ.");
            }
            if (reception.getAppointmentId() != null
                    && !requestedServiceType.equals(serviceType)) {
                throw new BusinessException(HttpStatus.CONFLICT, "SERVICE_TYPE_MISMATCH",
                        "Loại dịch vụ của Reception phải khớp với lịch hẹn.");
            }
            serviceType = requestedServiceType;
        }
        InspectionSelection inspectionSelection = inspectionSelection(reception);
        if ("GENERAL_REPAIR".equals(serviceType) && inspectionSelection == null
                && !hasPreliminaryDiagnosis(reception)) {
            throw new BusinessException(HttpStatus.UNPROCESSABLE_ENTITY, "PRELIMINARY_DIAGNOSIS_REQUIRED",
                    "Cần ghi chẩn đoán sơ bộ trước khi bàn giao sửa chữa chung.");
        }

        List<ReceptionIntakePhoto> receptionPhotos = loadReceptionIntakePhotos(reception.getId());
        JobCard jobCard = new JobCard();
        jobCard.setReceptionId(reception.getId());
        jobCard.setVin(reception.getVin());
        jobCard.setCustomerId(reception.getCustomerId());
        jobCard.setServiceAdvisorId(resolveReceptionServiceAdvisor(reception, changedBy, authentication));
        jobCard.setForemanId(resolveReceptionForeman(
                request == null ? null : request.foremanId(), changedBy, authentication));
        jobCard.setIntakeOdometer(reception.getOdometerAtReception());
        jobCard.setFuelLevel(reception.getFuelLevel());
        jobCard.setIntakeImages(serializeIntakeImageUrls(receptionPhotos, null));
        jobCard.setInitialSymptoms(appendReceptionNotes(null, reception));
        jobCard.setServiceType(serviceType);
        if (request != null) {
            jobCard.setRecallCampaignId(request.recallCampaignId());
            jobCard.setRecallCampaignVinId(request.recallCampaignVinId());
            jobCard.setWarrantyClaimId(request.warrantyClaimId());
            jobCard.setBillingMode(request.billingMode());
            jobCard.setWarrantyOverride(request.warrantyOverride());
            jobCard.setWarrantyOverrideReason(request.warrantyOverrideReason() == null
                    ? request.reason() : request.warrantyOverrideReason().trim());
        }
        jobCard.setHandedOffAt(LocalDateTime.now(VIETNAM_ZONE));
        jobCard.setHandedOffBy(resolveHandedOffBy(changedBy, jobCard.getServiceAdvisorId(), authentication));
        if (inspectionSelection != null) {
            applyInspectionSelection(jobCard, inspectionSelection);
        }

        JobCard saved = createWithStatus(jobCard, changedBy, "INTAKE", authentication);
        copyReceptionIntakePhotos(saved.getId(), receptionPhotos);
        createTasksFromReception(saved, reception, serviceType, changedBy, requestItems);
        recordChange(saved, null, "CREATED_FROM_RECEPTION", "reception_id", null,
                reception.getId().toString(), "Tạo Job Card từ Reception RECEIVED.", changedBy);
        return new JobCardIntakeResult(saved, true);
    }

    private List<ReceptionIntakePhoto> loadReceptionIntakePhotos(UUID receptionId) {
        if (receptionIntakePhotoRepository == null || receptionId == null) {
            return List.of();
        }
        List<ReceptionIntakePhoto> photos =
                receptionIntakePhotoRepository.findByReceptionIdOrderByCreatedAtAscIdAsc(receptionId);
        return photos == null ? List.of() : photos;
    }

    private String resolvePhotoUrl(ReceptionIntakePhoto photo) {
        if (photo == null) {
            return null;
        }
        if (minioStorageService != null && hasText(photo.getObjectKey())) {
            return minioStorageService.publicUrlForObject(photo.getObjectKey());
        }
        return hasText(photo.getPhotoUrl()) ? photo.getPhotoUrl().trim() : null;
    }

    private String serializeIntakeImageUrls(
            List<ReceptionIntakePhoto> receptionPhotos, String existingIntakeImagesJson) {
        java.util.LinkedHashSet<String> urls = new java.util.LinkedHashSet<>();
        if (hasText(existingIntakeImagesJson) && !"[]".equals(existingIntakeImagesJson.trim())) {
            try {
                List<String> existing = objectMapper.readValue(
                        existingIntakeImagesJson,
                        objectMapper.getTypeFactory().constructCollectionType(List.class, String.class));
                if (existing != null) {
                    existing.stream().filter(this::hasText).map(String::trim).forEach(urls::add);
                }
            } catch (Exception ignored) {
                // Ignore malformed legacy intake_images JSON and rebuild cleanly from reception photos.
            }
        }
        if (receptionPhotos != null) {
            for (ReceptionIntakePhoto photo : receptionPhotos) {
                String url = resolvePhotoUrl(photo);
                if (hasText(url)) {
                    urls.add(url);
                }
            }
        }
        if (urls.isEmpty()) {
            return "[]";
        }
        return writeJson(new ArrayList<>(urls));
    }

    private void copyReceptionIntakePhotos(UUID jobCardId, List<ReceptionIntakePhoto> receptionPhotos) {
        if (jobCardIntakePhotoRepository == null || jobCardId == null
                || receptionPhotos == null || receptionPhotos.isEmpty()) {
            return;
        }
        List<JobCardIntakePhoto> copied = new ArrayList<>(receptionPhotos.size());
        for (ReceptionIntakePhoto source : receptionPhotos) {
            if (source == null || !hasText(source.getObjectKey())) {
                continue;
            }
            String photoUrl = resolvePhotoUrl(source);
            if (!hasText(photoUrl)) {
                continue;
            }
            JobCardIntakePhoto target = new JobCardIntakePhoto(
                    jobCardId,
                    source.getObjectKey(),
                    photoUrl,
                    hasText(source.getContentType()) ? source.getContentType() : "image/jpeg");
            if (source.getCreatedAt() != null) {
                target.setCreatedAt(source.getCreatedAt().atZone(VIETNAM_ZONE).toOffsetDateTime());
            }
            copied.add(target);
        }
        if (!copied.isEmpty()) {
            jobCardIntakePhotoRepository.saveAll(copied);
        }
    }

    private UUID resolveReceptionServiceAdvisor(
            Reception reception, String actor, Authentication authentication) {
        if (workshopPersonnelRepository == null) {
            throw new BusinessException(HttpStatus.FORBIDDEN, "SERVICE_ADVISOR_REQUIRED",
                    "Không thể xác định Cố vấn dịch vụ.");
        }
        try {
            return authentication == null
                    ? resolveServiceAdvisorId(actor)
                    : resolveServiceAdvisorId(authentication);
        } catch (BusinessException actorIsNotAdvisor) {
            try {
                return resolveServiceAdvisorId(reception.getCreatedBy());
            } catch (BusinessException receptionCreatorIsNotAdvisor) {
                throw new BusinessException(HttpStatus.CONFLICT, "SERVICE_ADVISOR_REQUIRED",
                        "Reception chưa được gắn với Cố vấn dịch vụ đang hoạt động.");
            }
        }
    }

    private UUID resolveIntakeServiceAdvisor(
            UUID requestedAdvisorId, String actor, Reception reception, Authentication authentication) {
        try {
            return authentication == null
                    ? resolveServiceAdvisorId(actor)
                    : resolveServiceAdvisorId(authentication);
        } catch (BusinessException actorIsNotAdvisor) {
            if (requestedAdvisorId != null && workshopPersonnelRepository != null
                    && workshopPersonnelRepository
                            .findByIdAndRoleCodeAndActiveTrue(requestedAdvisorId, "SERVICE_ADVISOR").isPresent()) {
                return requestedAdvisorId;
            }
            if (reception != null) {
                return resolveReceptionServiceAdvisor(reception, actor, authentication);
            }
            if (workshopPersonnelRepository != null) {
                return workshopPersonnelRepository
                        .findFirstByRoleCodeAndActiveTrueOrderByIdAsc("SERVICE_ADVISOR")
                        .map(WorkshopPersonnel::getId)
                        .orElseThrow(() -> new BusinessException(HttpStatus.CONFLICT,
                                "SERVICE_ADVISOR_REQUIRED",
                                "Cần có Cố vấn dịch vụ đang hoạt động để mở Job Card."));
            }
            throw actorIsNotAdvisor;
        }
    }

    private UUID resolveReceptionForeman(
            UUID requestedForemanId, String actor, Authentication authentication) {
        if (workshopPersonnelRepository == null) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "FOREMAN_INVALID",
                    "Không thể xác định Quản đốc đang hoạt động.");
        }
        if (requestedForemanId != null) {
            validateForeman(requestedForemanId);
            return requestedForemanId;
        }
        if (authentication != null) {
            UUID actorForemanId = WorkshopPersonnelIdentity
                    .findActive(authentication, "FOREMAN_QC", workshopPersonnelRepository)
                    .map(WorkshopPersonnel::getId)
                    .orElse(null);
            if (actorForemanId != null) {
                return actorForemanId;
            }
        } else {
            try {
                UUID actorForemanId = UUID.fromString(actor);
                if (workshopPersonnelRepository
                        .findByIdAndRoleCodeAndActiveTrue(actorForemanId, "FOREMAN_QC").isPresent()) {
                    return actorForemanId;
                }
            } catch (IllegalArgumentException ignored) {
                // Login names are resolved through the active personnel fallback below.
            }
        }
        return workshopPersonnelRepository.findFirstByRoleCodeAndActiveTrueOrderByIdAsc("FOREMAN_QC")
                .map(WorkshopPersonnel::getId)
                .orElseThrow(() -> new BusinessException(HttpStatus.CONFLICT, "FOREMAN_REQUIRED",
                        "Cần có Quản đốc FOREMAN_QC đang hoạt động để mở Job Card."));
    }

    private String resolveReceptionServiceType(Reception reception, List<ServiceRequestItem> requestItems) {
        if (reception.getAppointmentId() != null && appointmentRepository != null) {
            return appointmentRepository.findById(reception.getAppointmentId())
                    .map(Appointment::getServiceType)
                    .map(this::toJobCardServiceType)
                    .orElse("GENERAL_REPAIR");
        }
        if (reception.getInspectionPackageCode() != null && !reception.getInspectionPackageCode().isBlank()) {
            return "INSPECTION_PACKAGE";
        }
        boolean hasActiveMaintenancePackage = requestItems != null && requestItems.stream()
                .filter(item -> item != null
                        && !"CANCELLED".equals(item.getApprovalStatus())
                        && !"REJECTED".equals(item.getApprovalStatus()))
                .anyMatch(item -> "MAINTENANCE_PACKAGE".equals(item.getItemType()));
        if (hasActiveMaintenancePackage) {
            return "PERIODIC_MAINTENANCE";
        }
        return "GENERAL_REPAIR";
    }

    private String appendReceptionNotes(String initialSymptoms, Reception reception) {
        List<String> notes = new java.util.ArrayList<>();
        if (initialSymptoms != null && !initialSymptoms.isBlank()) {
            notes.add(initialSymptoms.trim());
        }
        if (reception.getCheckInNote() != null && !reception.getCheckInNote().isBlank()) {
            notes.add("Ghi chú tiếp nhận: " + reception.getCheckInNote().trim());
        }
        if (reception.getPreliminarySymptoms() != null && !reception.getPreliminarySymptoms().isBlank()) {
            notes.add("Triệu chứng sơ bộ: " + reception.getPreliminarySymptoms().trim());
        }
        if (reception.getPreliminaryFindings() != null && !reception.getPreliminaryFindings().isBlank()) {
            notes.add("Đánh giá sơ bộ: " + reception.getPreliminaryFindings().trim());
        }
        if (reception.getPreliminaryChecks() != null && reception.getPreliminaryChecks().length > 0) {
            notes.add("Hướng kiểm tra sơ bộ: " + String.join("; ", reception.getPreliminaryChecks()));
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
        String vehicleModel = null;
        boolean vehicleModelLoaded = false;
        List<ServiceOperation> catalogOperations = null;
        Set<UUID> existingSourceItemIds = new HashSet<>();
        Set<String> createdOperationCodes = new HashSet<>();
        Set<String> createdDeduplicationKeys = new HashSet<>();
        if (jobTaskRepository != null && jobCard.getId() != null) {
            List<JobTask> existingTasks = jobTaskRepository.findByJobCardId(jobCard.getId());
            if (existingTasks != null) {
                for (JobTask existingTask : existingTasks) {
                    if (existingTask == null || "CANCELLED".equals(existingTask.getStatus())) {
                        continue;
                    }
                    if (existingTask.getSourceRequestItemId() != null) {
                        existingSourceItemIds.add(existingTask.getSourceRequestItemId());
                    }
                    if (hasText(existingTask.getOperationCode())) {
                        createdOperationCodes.add(existingTask.getOperationCode().trim().toUpperCase(java.util.Locale.ROOT));
                    }
                }
            }
        }
        List<ServiceRequestItem> deduplicatedItems = deduplicateReceptionItems(requestItems);
        for (ServiceRequestItem item : deduplicatedItems) {
            if ("CANCELLED".equals(item.getApprovalStatus()) || "REJECTED".equals(item.getApprovalStatus())) {
                continue;
            }
            if (item.getId() != null && existingSourceItemIds.contains(item.getId())) {
                hasTask = true;
                continue;
            }
            if (jobCard.getInspectionPackageCode() != null
                    && "INSPECTION_FEE".equalsIgnoreCase(item.getItemCode())) {
                continue;
            }
            if ("MAINTENANCE_PACKAGE".equals(item.getItemType())) {
                createTasksFromMaintenancePackage(jobCard, reception, item, changedBy, createdOperationCodes);
                hasTask = true;
            } else {
                String normalizedItemType = normalizeValue(item.getItemType());
                if ("OPERATION".equals(normalizedItemType)
                        || "REPAIR".equals(normalizedItemType)
                        || "DIAGNOSTIC".equals(normalizedItemType)
                        || "PARTS".equals(normalizedItemType)) {
                    if (!vehicleModelLoaded) {
                        vehicleModel = resolveVehicleModel(reception.getVin());
                        vehicleModelLoaded = true;
                    }
                    if (catalogOperations == null) {
                        catalogOperations = loadActiveCatalogOperations(vehicleModel);
                    }
                }
                JobTask task = createReceptionTask(
                        jobCard, reception, item, serviceType, vehicleModel, catalogOperations);
                String taskDedupKey = receptionTaskDeduplicationKey(task);
                if (taskDedupKey != null && !createdDeduplicationKeys.add(taskDedupKey)) {
                    continue;
                }
                if (hasText(task.getOperationCode())
                        && !"OPERATION".equals(normalizedItemType)
                        && createdOperationCodes.contains(task.getOperationCode().trim().toUpperCase(java.util.Locale.ROOT))
                        && "IN_PACKAGE".equals(task.getApprovalOrigin())) {
                    continue;
                }
                JobTask savedTask = jobTaskRepository.save(task);
                if (item.getId() != null) {
                    existingSourceItemIds.add(item.getId());
                }
                if (hasText(savedTask.getOperationCode())) {
                    createdOperationCodes.add(savedTask.getOperationCode().trim().toUpperCase(java.util.Locale.ROOT));
                }
                if ("INSPECTION_FEE".equalsIgnoreCase(savedTask.getOperationCode())) {
                    java.math.BigDecimal fee = savedTask.getStandardLaborHours()
                            .multiply(savedTask.getHourlyRate())
                            .setScale(2, java.math.RoundingMode.HALF_UP);
                    jobCard.setInspectionFeeQuoted(fee);
                    jobCard.setInspectionFeePayable(fee);
                    jobCardRepository.save(jobCard);
                }
                recordChange(jobCard, savedTask, "TASK_CREATED", "source_request_item_id", null,
                        item.getId() == null ? null : item.getId().toString(),
                        "Tạo task từ hạng mục Reception.", changedBy);
                hasTask = true;
            }
        }
        if (jobCard.getInspectionPackageCode() != null) {
            createInspectionGroupTasks(jobCard, reception, changedBy);
            hasTask = true;
        } else if ("GENERAL_REPAIR".equals(serviceType)
                && jobTaskRepository.findByJobCardId(jobCard.getId()).stream()
                        .noneMatch(task -> "DIAGNOSIS".equals(task.getTaskType())
                                && !"CANCELLED".equals(task.getStatus())
                                && "NOT_REQUIRED".equals(task.getApprovalStatus()))) {
            createGeneralRepairDiagnosisTask(jobCard, reception, changedBy);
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
            task.setApprovalOrigin("IN_PACKAGE");
            task.setNotes(reception.getCheckInNote());
            task.setUpdatedAt(OffsetDateTime.now(VIETNAM_ZONE));
            JobTask savedTask = jobTaskRepository.save(task);
            recordChange(jobCard, savedTask, "TASK_CREATED", "task_type", null, "DIAGNOSIS",
                    "Tạo task kiểm tra theo yêu cầu khách hàng.", changedBy);
        }
    }

    private JobTask createReceptionTask(
            JobCard jobCard, Reception reception, ServiceRequestItem item, String serviceType,
            String vehicleModel, List<ServiceOperation> catalogOperations) {
        JobTask task = new JobTask();
        task.setJobCardId(jobCard.getId());
        String nameSnapshot = item.getNameSnapshot() == null ? "" : item.getNameSnapshot();
        task.setTaskName(nameSnapshot.substring(0, Math.min(128, nameSnapshot.length())));
        task.setOperationCode(null);
        task.setStandardLaborHours(java.math.BigDecimal.ZERO);
        task.setHourlyRate(java.math.BigDecimal.ZERO);
        task.setStatus("PENDING");
        task.setTaskType(resolveTaskType(item.getItemType(), serviceType));
        String approvalOrigin = item.getApprovalOrigin() == null || item.getApprovalOrigin().isBlank()
                ? "RECEPTION_ADDON" : item.getApprovalOrigin().trim().toUpperCase(java.util.Locale.ROOT);
        task.setApprovalOrigin(approvalOrigin);
        task.setApprovalStatus("IN_PACKAGE".equals(approvalOrigin)
                ? "NOT_REQUIRED" : resolveTaskApprovalStatus(item.getApprovalStatus()));
        task.setSourceType("RECEPTION_REQUEST");
        task.setSourceRequestItemId(item.getId());
        task.setNotes(item.getDescription() == null ? item.getDiagnosisNote() : item.getDescription());
        task.setBillingParty(billingPartyForJobCard(jobCard));
        String normalizedItemType = normalizeValue(item.getItemType());
        if ("OPERATION".equals(normalizedItemType) && hasText(item.getItemCode())) {
            applyOperationPricing(task, item.getItemCode(), vehicleModel, catalogOperations);
        } else if ("REPAIR".equals(normalizedItemType)
                || "DIAGNOSTIC".equals(normalizedItemType)
                || "PARTS".equals(normalizedItemType)
                || "OPERATION".equals(normalizedItemType)) {
            resolveReceptionCatalogPricing(item, vehicleModel, catalogOperations)
                    .ifPresent(pricing -> applyResolvedCatalogPricing(task, pricing));
        }
        if ("INSPECTION_FEE".equalsIgnoreCase(item.getItemCode())) {
            task.setTaskType("DIAGNOSIS");
        }
        applyPolicyTaskPricing(task);
        task.setUpdatedAt(OffsetDateTime.now(VIETNAM_ZONE));
        return task;
    }

    private void createTasksFromMaintenancePackage(
            JobCard jobCard, Reception reception, ServiceRequestItem item, String changedBy,
            Set<String> createdOperationCodes) {
        if (maintenancePackageRepository == null
                || maintenancePackageOperationRepository == null || serviceOperationRepository == null) {
            throw new IllegalStateException("Maintenance package task dependencies are not configured");
        }
        MaintenancePackage maintenancePackage = maintenancePackageRepository
                .findByCodeIgnoreCaseAndActiveTrue(item.getItemCode())
                .orElseThrow(() -> new BusinessException(HttpStatus.UNPROCESSABLE_ENTITY,
                        "MAINTENANCE_PACKAGE_NOT_FOUND", "Không tìm thấy gói bảo dưỡng đang hoạt động."));
        List<MaintenancePackageOperation> links =
                maintenancePackageOperationRepository.findByMaintenancePackageIdOrderBySortOrderAscOperationIdAsc(
                        maintenancePackage.getId());
        Map<UUID, ServiceOperation> operationsById = new HashMap<>();
        serviceOperationRepository.findAllById(links.stream()
                .map(MaintenancePackageOperation::getOperationId).toList())
                .stream().filter(ServiceOperation::isActive)
                .forEach(operation -> operationsById.put(operation.getId(), operation));
        String vehicleModel = resolveVehicleModel(reception.getVin());
        List<ServiceOperation> operations = links.stream()
                .map(link -> operationsById.get(link.getOperationId()))
                .filter(java.util.Objects::nonNull)
                .filter(operation -> isOperationApplicableToModel(operation, vehicleModel))
                .toList();
        if (operations.isEmpty()) {
            throw new BusinessException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "MAINTENANCE_PACKAGE_OPERATIONS_MISSING",
                    "Gói bảo dưỡng chưa có thao tác dịch vụ phù hợp với model xe.");
        }
        for (ServiceOperation operation : operations) {
            String normalizedCode = hasText(operation.getOperationCode())
                    ? operation.getOperationCode().trim().toUpperCase(java.util.Locale.ROOT) : null;
            if (normalizedCode != null && createdOperationCodes != null
                    && !createdOperationCodes.add(normalizedCode)) {
                continue;
            }
            JobTask task = new JobTask();
            task.setJobCardId(jobCard.getId());
            task.setTaskName(operation.getName());
            task.setOperationCode(operation.getOperationCode());
            task.setStandardLaborHours(operation.getStandardLaborHours());
            task.setHourlyRate(operation.getDefaultHourlyRate());
            task.setStatus("PENDING");
            task.setTaskType("MAINTENANCE");
            task.setApprovalStatus("NOT_REQUIRED");
            task.setApprovalOrigin("IN_PACKAGE");
            task.setSourceType("RECEPTION_REQUEST");
            task.setSourceRequestItemId(item.getId());
            task.setNotes(item.getDescription());
            task.setBillingParty(billingPartyForJobCard(jobCard));
            applyPolicyTaskPricing(task);
            task.setUpdatedAt(OffsetDateTime.now(VIETNAM_ZONE));
            JobTask saved = jobTaskRepository.save(task);
            recordChange(jobCard, saved, "TASK_CREATED", "operation_code", null,
                    operation.getOperationCode(), "Tạo task theo thao tác trong gói bảo dưỡng.", changedBy);
        }
    }

    private List<ServiceRequestItem> deduplicateReceptionItems(List<ServiceRequestItem> requestItems) {
        if (requestItems == null || requestItems.isEmpty()) {
            return List.of();
        }
        java.util.LinkedHashMap<String, ServiceRequestItem> byKey = new java.util.LinkedHashMap<>();
        List<ServiceRequestItem> result = new ArrayList<>();
        for (ServiceRequestItem item : requestItems) {
            if (item == null) {
                continue;
            }
            if ("CANCELLED".equals(item.getApprovalStatus()) || "REJECTED".equals(item.getApprovalStatus())) {
                continue;
            }
            String key = receptionItemDeduplicationKey(item);
            if (key == null) {
                result.add(item);
                continue;
            }
            ServiceRequestItem existing = byKey.get(key);
            if (existing == null) {
                byKey.put(key, item);
            } else if (!"ACCEPTED".equals(existing.getApprovalStatus())
                    && "ACCEPTED".equals(item.getApprovalStatus())) {
                byKey.put(key, item);
            }
        }
        result.addAll(byKey.values());
        return result;
    }

    private String receptionItemDeduplicationKey(ServiceRequestItem item) {
        String type = normalizeValue(item.getItemType());
        if (hasText(item.getItemCode())) {
            return type + "|CODE:" + item.getItemCode().trim().toUpperCase(java.util.Locale.ROOT);
        }
        String normalizedName = normalizeOperationName(item.getNameSnapshot());
        if (normalizedName == null) {
            return null;
        }
        return type + "|NAME:" + normalizedName;
    }

    private String receptionTaskDeduplicationKey(JobTask task) {
        if (task == null) {
            return null;
        }
        String type = normalizeValue(task.getTaskType());
        String normalizedName = normalizeOperationName(task.getTaskName());
        if (normalizedName == null) {
            return null;
        }
        return type + "|" + normalizedName;
    }

    private void applyOperationPricing(
            JobTask task, String operationCode, String vehicleModel, List<ServiceOperation> catalogOperations) {
        if (serviceOperationRepository == null) {
            throw new IllegalStateException("Service operation dependency is not configured");
        }
        ServiceOperation operation = findOperationByCode(operationCode, vehicleModel, catalogOperations)
                .orElseThrow(() -> new BusinessException(HttpStatus.UNPROCESSABLE_ENTITY,
                        "SERVICE_OPERATION_NOT_FOUND",
                        "Không tìm thấy thao tác dịch vụ đang hoạt động để định giá task."));
        applyMatchedOperationPricing(task, operation, true);
    }

    private record ResolvedCatalogPricing(
            String operationCode,
            java.math.BigDecimal standardLaborHours,
            java.math.BigDecimal hourlyRate) {
    }

    private Optional<ResolvedCatalogPricing> resolveReceptionCatalogPricing(
            ServiceRequestItem item, String vehicleModel, List<ServiceOperation> catalogOperations) {
        if (serviceOperationRepository == null || item == null) {
            return Optional.empty();
        }
        if (hasText(item.getItemCode())) {
            return findOperationByCode(item.getItemCode(), vehicleModel, catalogOperations)
                    .map(operation -> new ResolvedCatalogPricing(
                            operation.getOperationCode(),
                            operation.getStandardLaborHours(),
                            operation.getDefaultHourlyRate()));
        }
        Optional<ServiceOperation> single = findUniqueOperationByNameOrSynonym(
                item.getNameSnapshot(), vehicleModel, catalogOperations);
        if (single.isPresent()) {
            ServiceOperation operation = single.get();
            return Optional.of(new ResolvedCatalogPricing(
                    operation.getOperationCode(),
                    operation.getStandardLaborHours(),
                    operation.getDefaultHourlyRate()));
        }
        return resolveCompoundCatalogPricing(item.getNameSnapshot(), vehicleModel, catalogOperations);
    }

    private Optional<ServiceOperation> findUniqueOperationByNameOrSynonym(
            String nameSnapshot, String vehicleModel, List<ServiceOperation> catalogOperations) {
        Optional<ServiceOperation> exact = findUniqueOperationByName(nameSnapshot, vehicleModel, catalogOperations);
        if (exact.isPresent()) {
            return exact;
        }
        String normalized = normalizeOperationName(nameSnapshot);
        if (normalized == null) {
            return Optional.empty();
        }
        String aliased = applyWorkshopNameAliases(normalized);
        if (aliased.equals(normalized)) {
            return Optional.empty();
        }
        return findUniqueOperationByNormalizedName(aliased, vehicleModel, catalogOperations);
    }

    private Optional<ResolvedCatalogPricing> resolveCompoundCatalogPricing(
            String nameSnapshot, String vehicleModel, List<ServiceOperation> catalogOperations) {
        String normalized = normalizeOperationName(nameSnapshot);
        if (normalized == null || catalogOperations == null || catalogOperations.isEmpty()) {
            return Optional.empty();
        }
        String[] rawParts = normalized.split("\\s*(?:&|\\+|,|/|\\bva\\b)\\s*");
        if (rawParts.length < 2) {
            return Optional.empty();
        }
        String leadingAction = extractLeadingActionPrefix(rawParts[0].trim());
        List<ServiceOperation> matchedOperations = new ArrayList<>();
        Set<String> seenCodes = new HashSet<>();
        for (int index = 0; index < rawParts.length; index++) {
            String segment = rawParts[index].trim();
            if (segment.isEmpty()) {
                return Optional.empty();
            }
            if (index > 0 && leadingAction != null && extractLeadingActionPrefix(segment) == null) {
                segment = leadingAction + " " + segment;
            }
            Optional<ServiceOperation> matched = findUniqueOperationByNormalizedName(
                    segment, vehicleModel, catalogOperations);
            if (matched.isEmpty()) {
                String aliased = applyWorkshopNameAliases(segment);
                if (!aliased.equals(segment)) {
                    matched = findUniqueOperationByNormalizedName(aliased, vehicleModel, catalogOperations);
                }
            }
            if (matched.isEmpty()) {
                return Optional.empty();
            }
            ServiceOperation operation = matched.get();
            String codeKey = operation.getOperationCode() == null
                    ? operation.getName() : operation.getOperationCode().trim().toUpperCase(java.util.Locale.ROOT);
            if (!seenCodes.add(codeKey)) {
                return Optional.empty();
            }
            matchedOperations.add(operation);
        }
        if (matchedOperations.size() < 2) {
            return Optional.empty();
        }
        java.math.BigDecimal totalHours = matchedOperations.stream()
                .map(operation -> operation.getStandardLaborHours() == null
                        ? java.math.BigDecimal.ZERO : operation.getStandardLaborHours())
                .reduce(java.math.BigDecimal.ZERO, java.math.BigDecimal::add)
                .setScale(2, java.math.RoundingMode.HALF_UP);
        java.math.BigDecimal totalAmount = matchedOperations.stream()
                .map(operation -> {
                    java.math.BigDecimal hours = operation.getStandardLaborHours() == null
                            ? java.math.BigDecimal.ZERO : operation.getStandardLaborHours();
                    java.math.BigDecimal rate = operation.getDefaultHourlyRate() == null
                            ? java.math.BigDecimal.ZERO : operation.getDefaultHourlyRate();
                    return hours.multiply(rate);
                })
                .reduce(java.math.BigDecimal.ZERO, java.math.BigDecimal::add);
        java.math.BigDecimal effectiveRate = totalHours.signum() > 0
                ? totalAmount.divide(totalHours, 2, java.math.RoundingMode.HALF_UP)
                : matchedOperations.get(0).getDefaultHourlyRate();
        return Optional.of(new ResolvedCatalogPricing(
                matchedOperations.get(0).getOperationCode(),
                totalHours,
                effectiveRate == null ? java.math.BigDecimal.ZERO : effectiveRate));
    }

    private String extractLeadingActionPrefix(String normalizedSegment) {
        for (String prefix : List.of("kiem tra ", "ve sinh ", "can chinh ", "bao duong ", "thay ", "dao ", "sua ")) {
            if (normalizedSegment.startsWith(prefix)) {
                return prefix.trim();
            }
        }
        return null;
    }

    private String applyWorkshopNameAliases(String normalized) {
        return normalized
                .replaceAll("\\bdau nhot dong co\\b", "dau dong co")
                .replaceAll("\\bdau nhot may\\b", "dau dong co")
                .replaceAll("\\bnhot dong co\\b", "dau dong co")
                .replaceAll("\\bnhot may\\b", "dau dong co")
                .replaceAll("\\bdau nhot\\b", "dau dong co")
                .replaceAll("\\bdau may\\b", "dau dong co")
                .replaceAll("\\bloc nhot\\b", "loc dau")
                .replaceAll("\\bnhot hop so\\b", "dau hop so")
                .trim().replaceAll("\\s+", " ");
    }

    private void applyResolvedCatalogPricing(JobTask task, ResolvedCatalogPricing pricing) {
        task.setOperationCode(pricing.operationCode());
        task.setStandardLaborHours(pricing.standardLaborHours() == null
                ? java.math.BigDecimal.ZERO : pricing.standardLaborHours());
        task.setHourlyRate(pricing.hourlyRate() == null
                ? java.math.BigDecimal.ZERO : pricing.hourlyRate());
    }

    private Optional<ServiceOperation> findOperationByCode(
            String operationCode, String vehicleModel, List<ServiceOperation> catalogOperations) {
        if (serviceOperationRepository == null || !hasText(operationCode)) {
            return Optional.empty();
        }
        String normalizedCode = operationCode.trim().toUpperCase(java.util.Locale.ROOT);
        if (catalogOperations != null && !catalogOperations.isEmpty()) {
            List<ServiceOperation> codeMatches = catalogOperations.stream()
                    .filter(operation -> operation != null
                            && operation.isActive()
                            && operation.getOperationCode() != null
                            && normalizedCode.equalsIgnoreCase(operation.getOperationCode().trim()))
                    .toList();
            Optional<ServiceOperation> matched = selectSingleModelPreferredOperation(codeMatches, vehicleModel);
            if (matched.isPresent()) {
                return matched;
            }
        }
        return serviceOperationRepository.findByOperationCodeAndActiveTrue(normalizedCode)
                .filter(operation -> isOperationApplicableToModel(operation, vehicleModel));
    }

    private Optional<ServiceOperation> findUniqueOperationByName(
            String nameSnapshot, String vehicleModel, List<ServiceOperation> catalogOperations) {
        String normalizedTarget = normalizeOperationName(nameSnapshot);
        return findUniqueOperationByNormalizedName(normalizedTarget, vehicleModel, catalogOperations);
    }

    private Optional<ServiceOperation> findUniqueOperationByNormalizedName(
            String normalizedTarget, String vehicleModel, List<ServiceOperation> catalogOperations) {
        if (normalizedTarget == null || catalogOperations == null || catalogOperations.isEmpty()) {
            return Optional.empty();
        }
        List<ServiceOperation> exactMatches = catalogOperations.stream()
                .filter(operation -> operation != null
                        && operation.isActive()
                        && normalizedTarget.equals(normalizeOperationName(operation.getName())))
                .toList();
        return selectSingleModelPreferredOperation(exactMatches, vehicleModel);
    }

    private Optional<ServiceOperation> selectSingleModelPreferredOperation(
            List<ServiceOperation> matches, String vehicleModel) {
        if (matches == null || matches.isEmpty()) {
            return Optional.empty();
        }
        if (vehicleModel != null) {
            List<ServiceOperation> modelMatches = matches.stream()
                    .filter(operation -> vehicleModel.equals(VehicleModelCodes.normalize(operation.getModel())))
                    .toList();
            if (modelMatches.size() == 1) {
                return Optional.of(modelMatches.get(0));
            }
            if (modelMatches.size() > 1) {
                return Optional.empty();
            }
        }
        List<ServiceOperation> genericMatches = matches.stream()
                .filter(operation -> VehicleModelCodes.normalize(operation.getModel()) == null)
                .toList();
        return genericMatches.size() == 1 ? Optional.of(genericMatches.get(0)) : Optional.empty();
    }

    private boolean isOperationApplicableToModel(ServiceOperation operation, String vehicleModel) {
        if (operation == null || !operation.isActive()) {
            return false;
        }
        String operationModel = VehicleModelCodes.normalize(operation.getModel());
        return operationModel == null || (vehicleModel != null && operationModel.equals(vehicleModel));
    }

    private void applyMatchedOperationPricing(
            JobTask task, ServiceOperation operation, boolean overwriteTaskName) {
        if (overwriteTaskName || !hasText(task.getTaskName())) {
            task.setTaskName(operation.getName());
        }
        task.setOperationCode(operation.getOperationCode());
        task.setStandardLaborHours(operation.getStandardLaborHours());
        task.setHourlyRate(operation.getDefaultHourlyRate());
    }

    private List<ServiceOperation> loadActiveCatalogOperations(String vehicleModel) {
        if (serviceOperationRepository == null) {
            return List.of();
        }
        List<ServiceOperation> operations = vehicleModel == null
                ? serviceOperationRepository.findActiveGenericOperations()
                : serviceOperationRepository.findActiveOperationsForModel(vehicleModel);
        return operations == null ? List.of() : operations;
    }

    private String resolveVehicleModel(String vin) {
        if (customerVehicleRepository == null || !hasText(vin)) {
            return null;
        }
        return customerVehicleRepository.findById(vin)
                .map(vehicle -> {
                    String normalizedCode = VehicleModelCodes.normalize(vehicle.getModelCode());
                    if (normalizedCode != null) {
                        return normalizedCode;
                    }
                    return hasText(vehicle.getModel())
                            ? VehicleModelCodes.normalize(vehicle.getModel().trim().replaceAll("\\s+", "-"))
                            : null;
                })
                .orElse(null);
    }

    static String normalizeOperationName(String value) {
        if (value == null) {
            return null;
        }
        String collapsed = value.trim().replaceAll("\\s+", " ");
        if (collapsed.isEmpty()) {
            return null;
        }
        String decomposed = Normalizer.normalize(collapsed, Normalizer.Form.NFD);
        String withoutDiacritics = COMBINING_DIACRITICAL_MARKS.matcher(decomposed).replaceAll("");
        return withoutDiacritics
                .replace('đ', 'd')
                .replace('Đ', 'D')
                .toLowerCase(java.util.Locale.ROOT);
    }

    private boolean hasText(String value) {
        return value != null && !value.isBlank();
    }

    private String billingPartyForJobCard(JobCard jobCard) {
        return switch (normalizeValue(jobCard.getBillingMode())) {
            case "WARRANTY_ONLY" -> "WARRANTY";
            case "RECALL_ONLY" -> "RECALL";
            default -> "CUSTOMER";
        };
    }

    private void applyPolicyTaskPricing(JobTask task) {
        if (!"CUSTOMER".equals(task.getBillingParty())) {
            task.setHourlyRate(java.math.BigDecimal.ZERO);
            task.setApprovalStatus("NOT_REQUIRED");
        }
    }

    private void createGeneralRepairDiagnosisTask(
            JobCard jobCard, Reception reception, String changedBy) {
        List<String> details = new ArrayList<>();
        if (reception.getPreliminarySymptoms() != null && !reception.getPreliminarySymptoms().isBlank()) {
            details.add("Triệu chứng: " + reception.getPreliminarySymptoms().trim());
        }
        if (reception.getPreliminaryFindings() != null && !reception.getPreliminaryFindings().isBlank()) {
            details.add("Đánh giá sơ bộ: " + reception.getPreliminaryFindings().trim());
        }
        if (reception.getPreliminaryChecks() != null && reception.getPreliminaryChecks().length > 0) {
            details.add("Hướng kiểm tra: " + String.join("; ", reception.getPreliminaryChecks()));
        }
        JobTask task = new JobTask();
        task.setJobCardId(jobCard.getId());
        task.setTaskName("Kiểm tra và chẩn đoán theo yêu cầu khách hàng");
        task.setStandardLaborHours(java.math.BigDecimal.ZERO);
        task.setHourlyRate(java.math.BigDecimal.ZERO);
        task.setStatus("PENDING");
        task.setTaskType("DIAGNOSIS");
        task.setApprovalStatus("NOT_REQUIRED");
        task.setApprovalOrigin("RECEPTION_ADDON");
        task.setSourceType("RECEPTION_REQUEST");
        task.setNotes(String.join("\n", details));
        task.setUpdatedAt(OffsetDateTime.now(VIETNAM_ZONE));
        JobTask saved = jobTaskRepository.save(task);
        recordChange(jobCard, saved, "TASK_CREATED", "task_type", null, "DIAGNOSIS",
                "Tạo task chẩn đoán sơ bộ bắt buộc cho sửa chữa chung.", changedBy);
    }

    private void createInspectionGroupTasks(
            JobCard jobCard, Reception reception, String changedBy) {
        List<String> groupCodes = readInspectionSystemCodes(jobCard);
        Map<String, InspectionGroup> groups = inspectionCatalogService.listGroups().stream()
                .collect(java.util.stream.Collectors.toMap(InspectionGroup::getCode, group -> group));
        for (String code : groupCodes) {
            InspectionGroup group = groups.get(code);
            if (group == null) {
                throw new BusinessException(HttpStatus.UNPROCESSABLE_ENTITY, "INSPECTION_SYSTEM_INVALID",
                        "Gói kiểm tra có hệ thống không tồn tại hoặc đã ngừng hoạt động.");
            }
            JobTask task = new JobTask();
            task.setJobCardId(jobCard.getId());
            task.setTaskName("Kiểm tra hệ thống: " + group.getName());
            task.setStandardLaborHours(java.math.BigDecimal.ZERO);
            task.setHourlyRate(java.math.BigDecimal.ZERO);
            task.setStatus("PENDING");
            task.setTaskType("DIAGNOSIS");
            task.setApprovalStatus("NOT_REQUIRED");
            task.setApprovalOrigin("IN_PACKAGE");
            task.setSourceType("INSPECTION_PACKAGE");
            String checkInNote = reception == null || reception.getCheckInNote() == null
                    ? "" : reception.getCheckInNote();
            task.setNotes("[NHÓM:" + group.getCode() + "]\n" + checkInNote);
            task.setUpdatedAt(OffsetDateTime.now(VIETNAM_ZONE));
            JobTask saved = jobTaskRepository.save(task);
            recordChange(jobCard, saved, "TASK_CREATED", "source_type", null, "INSPECTION_PACKAGE",
                    "Tạo task kiểm tra theo nhóm hệ thống.", changedBy);
        }
    }

    private List<String> readInspectionSystemCodes(JobCard jobCard) {
        try {
            return objectMapper.readValue(jobCard.getInspectionSystemCodes(),
                    objectMapper.getTypeFactory().constructCollectionType(List.class, String.class));
        } catch (Exception exception) {
            throw new IllegalStateException("Stored inspection system codes are invalid JSON", exception);
        }
    }

    private boolean hasPreliminaryDiagnosis(Reception reception) {
        return (reception.getPreliminarySymptoms() != null && !reception.getPreliminarySymptoms().isBlank())
                || (reception.getPreliminaryFindings() != null && !reception.getPreliminaryFindings().isBlank())
                || (reception.getPreliminaryChecks() != null && reception.getPreliminaryChecks().length > 0);
    }

    private InspectionSelection inspectionSelection(Reception reception) {
        if (reception.getInspectionPackageCode() != null
                && !reception.getInspectionPackageCode().isBlank()) {
            return inspectionSelection(reception.getInspectionPackageCode(),
                    reception.getInspectionSystemCodes());
        }
        return null;
    }

    private InspectionSelection inspectionSelection(String packageCode, String systemsJson) {
        if (packageCode == null || packageCode.isBlank()) return null;
        try {
            List<String> systems = systemsJson == null || systemsJson.isBlank()
                    ? List.of()
                    : objectMapper.readValue(systemsJson,
                            new com.fasterxml.jackson.core.type.TypeReference<List<String>>() { });
            return new InspectionSelection(packageCode.trim().toUpperCase(java.util.Locale.ROOT),
                    systems.stream().map(code -> code.trim().toUpperCase(java.util.Locale.ROOT))
                            .distinct().toList());
        } catch (com.fasterxml.jackson.core.JsonProcessingException exception) {
            throw new BusinessException(HttpStatus.INTERNAL_SERVER_ERROR, "INSPECTION_SYSTEMS_INVALID",
                    "Danh sách hệ thống kiểm tra đã lưu không hợp lệ.", exception);
        }
    }

    private void applyInspectionSelection(JobCard jobCard, InspectionSelection selection) {
        if (inspectionCatalogService == null) {
            throw new IllegalStateException("Inspection catalog dependency is not configured");
        }
        List<String> systems = selection.systemCodes();
        if ("GENERAL".equals(selection.packageCode()) && systems.isEmpty()) {
            systems = inspectionCatalogService.listGroups().stream().map(InspectionGroup::getCode).toList();
        }
        InspectionPackageQuoteResponse quote = inspectionCatalogService.quote(
                selection.packageCode(), new InspectionPackageQuoteRequest(systems, "PENDING"));
        jobCard.setInspectionPackageCode(quote.packageCode());
        jobCard.setInspectionSystemCodes(writeJson(systems));
        jobCard.setInspectionFeeQuoted(quote.base().add(quote.extra()));
        jobCard.setInspectionFeePayable(quote.payable());
    }

    @Transactional
    public JobCard updateInspectionSelection(UUID jobCardId, InspectionSelectionRequest request,
                                             String changedBy) {
        if (inspectionCatalogService == null || inspectionReportService == null
                || inspectionReportRepository == null) {
            throw new IllegalStateException("Inspection selection dependencies are not configured");
        }
        JobCard card = jobCardRepository.findByIdForUpdate(jobCardId)
                .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND, "JOB_CARD_NOT_FOUND",
                        "Không tìm thấy phiếu sửa chữa."));
        if (!Set.of("INTAKE", "INSPECTING").contains(card.getStatus())) {
            throw new BusinessException(HttpStatus.CONFLICT, "JOB_CARD_INVALID_STATE",
                    "Chỉ có thể đổi gói kiểm tra khi Job Card đang tiếp nhận hoặc kiểm tra.");
        }
        if (request == null || request.inspectionPackageCode() == null
                || request.inspectionPackageCode().isBlank()) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "INSPECTION_SELECTION_REQUIRED",
                    "Cần chọn gói và hệ thống kiểm tra.");
        }
        List<String> systems = request.systemCodes() == null ? List.of()
                : request.systemCodes().stream()
                        .map(code -> code == null ? null : code.trim().toUpperCase(java.util.Locale.ROOT))
                        .toList();
        if ("GENERAL".equalsIgnoreCase(request.inspectionPackageCode().trim()) && systems.isEmpty()) {
            systems = inspectionCatalogService.listGroups().stream().map(InspectionGroup::getCode).toList();
        }
        String resolution = card.getResolution() == null ? "PENDING" : card.getResolution();
        InspectionPackageQuoteResponse quote = inspectionCatalogService.quote(
                request.inspectionPackageCode(), new InspectionPackageQuoteRequest(systems, resolution));
        List<String> normalizedSystems = systems.stream()
                .map(code -> code == null ? null : code.trim().toUpperCase(java.util.Locale.ROOT))
                .toList();
        InspectionSelection current = inspectionSelection(
                card.getInspectionPackageCode(), card.getInspectionSystemCodes());
        InspectionSelection requested = new InspectionSelection(quote.packageCode(), normalizedSystems);
        if (current != null && requested.packageCode().equals(current.packageCode())
                && new HashSet<>(requested.systemCodes()).equals(new HashSet<>(current.systemCodes()))) {
            return card;
        }

        List<JobTask> tasks = jobTaskRepository.findByJobCardIdForUpdate(jobCardId);
        boolean repairStarted = tasks.stream()
                .filter(task -> !"DIAGNOSIS".equals(task.getTaskType()))
                .anyMatch(task -> Set.of("IN_PROGRESS", "FINISHED").contains(task.getStatus()));
        boolean reportAccepted = inspectionReportRepository != null
                && inspectionReportRepository.findFirstByJobCardIdOrderByCreatedAtDesc(jobCardId)
                        .map(report -> "ACCEPTED".equals(report.getStatus())).orElse(false);
        if (repairStarted || reportAccepted) {
            throw new BusinessException(HttpStatus.CONFLICT, "INSPECTION_PACKAGE_LOCKED",
                    "Không thể đổi gói sau khi sửa chữa bắt đầu hoặc báo cáo đã được nghiệm thu.");
        }

        inspectionReportService.resetForPackageSelection(card, quote.packageCode(), normalizedSystems);
        card.setInspectionPackageCode(quote.packageCode());
        card.setInspectionSystemCodes(writeJson(normalizedSystems));
        card.setInspectionFeeQuoted(quote.base().add(quote.extra()));
        card.setInspectionFeePayable(quote.payable());
        card.setInspectionFeeCollectedAt(null);
        for (JobTask task : tasks) {
            if ("DIAGNOSIS".equals(task.getTaskType())
                    && Set.of("PENDING", "DISPATCHED").contains(task.getStatus())) {
                task.setStatus("CANCELLED");
                task.setBayId(null);
                task.setTechnicianId(null);
            }
        }
        jobTaskRepository.saveAll(tasks);
        Map<String, InspectionGroup> groups = inspectionCatalogService.listGroups().stream()
                .collect(java.util.stream.Collectors.toMap(InspectionGroup::getCode, group -> group));
        for (String code : normalizedSystems) {
            InspectionGroup group = groups.get(code);
            if (group == null) {
                throw new BusinessException(HttpStatus.UNPROCESSABLE_ENTITY, "INSPECTION_SYSTEM_INVALID",
                        "Gói kiểm tra có hệ thống không tồn tại hoặc đã ngừng hoạt động.");
            }
            JobTask task = new JobTask();
            task.setJobCardId(jobCardId);
            task.setTaskName("Kiểm tra hệ thống: " + group.getName());
            task.setStandardLaborHours(java.math.BigDecimal.ZERO);
            task.setHourlyRate(java.math.BigDecimal.ZERO);
            task.setStatus("PENDING");
            task.setTaskType("DIAGNOSIS");
            task.setApprovalStatus("NOT_REQUIRED");
            task.setApprovalOrigin("IN_PACKAGE");
            task.setSourceType("INSPECTION_PACKAGE");
            task.setNotes("[NHÓM:" + group.getCode() + "]");
            task.setUpdatedAt(OffsetDateTime.now(VIETNAM_ZONE));
            jobTaskRepository.save(task);
        }
        jobCardRepository.save(card);
        recordChange(card, null, "INSPECTION_SELECTION_UPDATED", "inspection_package_code",
                current == null ? null : current.packageCode(), quote.packageCode(),
                "Đổi gói và hệ thống kiểm tra.", changedBy);
        return card;
    }

    private String writeJson(List<String> value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (com.fasterxml.jackson.core.JsonProcessingException exception) {
            throw new BusinessException(HttpStatus.INTERNAL_SERVER_ERROR, "INSPECTION_SYSTEMS_SERIALIZATION_FAILED",
                    "Không thể lưu danh sách hệ thống kiểm tra.", exception);
        }
    }

    private record InspectionSelection(String packageCode, List<String> systemCodes) {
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
        String normalized = com.mekong.workshop.util.WorkshopServiceTypes
                .normalizeJobCardServiceType(appointmentServiceType);
        return normalized == null ? "GENERAL_REPAIR" : normalized;
    }

    private void validateAndSyncIntakeOdometer(
            JobCard jobCard, Integer odometer, CustomerVehicle lockedVehicle) {
        if (odometer == null) {
            return;
        }
        if (odometer < 0) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "JOB_CARD_ODOMETER_INVALID",
                    "Số km tiếp nhận không được âm.");
        }
        CustomerVehicle vehicle = lockedVehicle;
        if (vehicle == null && customerVehicleRepository != null && hasText(jobCard.getVin())) {
            vehicle = customerVehicleRepository.findByVinForUpdate(jobCard.getVin()).orElse(null);
            if (vehicle == null) {
                vehicle = customerVehicleRepository.findById(jobCard.getVin()).orElse(null);
            }
        }
        Appointment appointment = resolveLinkedAppointment(jobCard);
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
            java.util.Map<String, Object> details = new java.util.LinkedHashMap<>();
            details.put("minOdometer", minOdometer);
            details.put("intakeOdometer", odometer);
            if (vehicleMileage != null) {
                details.put("vehicleCurrentMileage", vehicleMileage);
            }
            if (appointmentMileage != null) {
                details.put("appointmentMileageMilestone", appointmentMileage);
            }
            throw new BusinessException(HttpStatus.BAD_REQUEST, "JOB_CARD_ODOMETER_INVALID",
                    "Số km tiếp nhận (" + odometer + " km) không được nhỏ hơn số km tối thiểu hợp lệ "
                            + minOdometer + " km theo " + source + ".",
                    details);
        }
        if (vehicle != null && customerVehicleRepository != null
                && (vehicle.getCurrentMileage() == null || odometer > vehicle.getCurrentMileage())) {
            vehicle.setCurrentMileage(odometer);
            customerVehicleRepository.save(vehicle);
        }
    }

    private Appointment resolveLinkedAppointment(JobCard jobCard) {
        if (jobCard == null || appointmentRepository == null) {
            return null;
        }
        UUID appointmentId = jobCard.getAppointmentId();
        if (appointmentId == null && jobCard.getReceptionId() != null && receptionRepository != null) {
            appointmentId = receptionRepository.findById(jobCard.getReceptionId())
                    .map(Reception::getAppointmentId)
                    .orElse(null);
        }
        return appointmentId == null ? null : appointmentRepository.findById(appointmentId).orElse(null);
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

    private UUID resolveServiceAdvisorId(Authentication authentication) {
        if (workshopPersonnelRepository == null) {
            throw new BusinessException(HttpStatus.FORBIDDEN, "SERVICE_ADVISOR_REQUIRED",
                    "Không thể xác định cố vấn dịch vụ đang đăng nhập.");
        }
        return WorkshopPersonnelIdentity.findActive(
                        authentication, "SERVICE_ADVISOR", workshopPersonnelRepository)
                .map(WorkshopPersonnel::getId)
                .orElseThrow(() -> new BusinessException(HttpStatus.FORBIDDEN, "SERVICE_ADVISOR_REQUIRED",
                        "Tài khoản không phải cố vấn dịch vụ đang hoạt động."));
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

    public List<JobCard> getVisibleToStaff(Authentication authentication) {
        if (hasAnyRole(authentication, Set.of("ROLE_ADMIN", "ROLE_MANAGER", "ROLE_GM", "ROLE_SERVICE_MANAGER",
                "ROLE_SYSTEM_ADMIN", "ROLE_GENERAL_MANAGER"))) {
            return jobCardRepository.findAll();
        }
        if (hasAnyRole(authentication, Set.of("ROLE_FOREMAN_QC", "ROLE_WARRANTY_SPECIALIST"))) {
            return jobCardRepository.findByHandedOffAtIsNotNull();
        }
        if (hasRole(authentication, "ROLE_SERVICE_ADVISOR")) {
            UUID personnelId = requirePersonnelId(authentication, "SERVICE_ADVISOR");
            return jobCardRepository.findByServiceAdvisorIdOrHandedOffBy(personnelId, personnelId);
        }
        if (hasRole(authentication, "ROLE_TECHNICIAN")) {
            UUID technicianId = requirePersonnelId(authentication, "TECHNICIAN");
            Set<UUID> cardIds = new HashSet<>();
            jobCardRepository.findByLeadTechnicianIdOrHelperTechnicianId(technicianId, technicianId).stream()
                    .filter(this::isHandedOffOrHistorical)
                    .map(JobCard::getId)
                    .forEach(cardIds::add);
            jobTaskRepository.findByTechnicianId(technicianId).stream()
                    .map(JobTask::getJobCardId)
                    .filter(java.util.Objects::nonNull)
                    .forEach(cardIds::add);
            return jobCardRepository.findAllById(cardIds).stream()
                    .filter(this::isHandedOffOrHistorical)
                    .toList();
        }
        throw new BusinessException(HttpStatus.FORBIDDEN, "JOB_CARD_FORBIDDEN",
                "Bạn không có quyền xem danh sách phiếu sửa chữa.");
    }

    public Page<JobCard> getVisibleForList(
            Authentication authentication,
            String vin,
            String status,
            LocalDate fromDate,
            LocalDate toDate,
            boolean includeHistorical,
            Pageable pageable) {
        if (fromDate != null && toDate != null && fromDate.isAfter(toDate)) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "INVALID_DATE_RANGE",
                    "fromDate không được sau toDate.");
        }
        if (toDate != null && toDate.equals(LocalDate.MAX)) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "INVALID_DATE_RANGE",
                    "toDate nằm ngoài phạm vi được hỗ trợ.");
        }

        String roleScope;
        UUID personnelId = null;
        UUID customerId = com.mekong.workshop.config.WorkshopCustomerIdentity.customerId(authentication);
        if (customerId != null) {
            roleScope = "CUSTOMER";
        } else if (hasAnyRole(authentication,
                Set.of("ROLE_ADMIN", "ROLE_MANAGER", "ROLE_GM", "ROLE_SERVICE_MANAGER",
                        "ROLE_SYSTEM_ADMIN", "ROLE_GENERAL_MANAGER"))) {
            roleScope = "ALL";
        } else if (hasAnyRole(authentication, Set.of("ROLE_FOREMAN_QC", "ROLE_WARRANTY_SPECIALIST"))) {
            roleScope = "HANDED_OFF";
        } else if (hasRole(authentication, "ROLE_SERVICE_ADVISOR")) {
            roleScope = "ADVISOR";
            personnelId = requirePersonnelId(authentication, "SERVICE_ADVISOR");
        } else if (hasRole(authentication, "ROLE_TECHNICIAN")) {
            roleScope = "TECHNICIAN";
            personnelId = requirePersonnelId(authentication, "TECHNICIAN");
        } else {
            throw new BusinessException(HttpStatus.FORBIDDEN, "JOB_CARD_FORBIDDEN",
                    "Bạn không có quyền xem danh sách phiếu sửa chữa.");
        }

        LocalDateTime fromAt = fromDate == null ? null : fromDate.atStartOfDay();
        LocalDateTime toExclusive = toDate == null ? null : toDate.plusDays(1).atStartOfDay();
        String normalizedStatus = status == null || status.isBlank()
                ? null : status.trim().toUpperCase(java.util.Locale.ROOT);
        boolean explicitlyFiltered = normalizedStatus != null || fromAt != null || toExclusive != null
                || (vin != null && !vin.isBlank());
        return jobCardRepository.findVisibleForList(
                roleScope,
                personnelId == null ? java.util.UUID.fromString("00000000-0000-0000-0000-000000000000") : personnelId,
                customerId == null ? java.util.UUID.fromString("00000000-0000-0000-0000-000000000000") : customerId,
                vin != null && !vin.isBlank(), vin == null || vin.isBlank() ? "" : vin.trim().toUpperCase(java.util.Locale.ROOT),
                normalizedStatus != null, normalizedStatus == null ? "" : normalizedStatus,
                fromAt != null, fromAt == null ? LocalDateTime.of(1970, 1, 1, 0, 0) : fromAt,
                toExclusive != null, toExclusive == null ? LocalDateTime.of(2100, 1, 1, 0, 0) : toExclusive,
                includeHistorical || explicitlyFiltered,
                LocalDateTime.now(VIETNAM_ZONE).minusDays(LIST_RECENT_DAYS),
                LIST_ACTIVE_STATUSES, pageable);
    }

    public List<JobCard> getByVin(String vin) {
        return jobCardRepository.findByVin(vin);
    }

    public List<JobCard> getByStatus(String status) {
        return jobCardRepository.findByStatus(status);
    }

    public Page<JobCard> listForSettlement(Pageable pageable) {
        return jobCardRepository.findByStatus("PAYMENT_PENDING", pageable);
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

    public JobCard getVisibleToStaff(UUID id, Authentication authentication) {
        JobCard card = get(id);
        if (hasAnyRole(authentication, Set.of("ROLE_ADMIN", "ROLE_MANAGER", "ROLE_GM", "ROLE_SERVICE_MANAGER",
                "ROLE_SYSTEM_ADMIN", "ROLE_GENERAL_MANAGER"))) {
            return card;
        }
        boolean visible;
        if (hasRole(authentication, "ROLE_FOREMAN_QC")
                || hasRole(authentication, "ROLE_WARRANTY_SPECIALIST")) {
            visible = isHandedOffOrHistorical(card);
        } else if (hasRole(authentication, "ROLE_SERVICE_ADVISOR")) {
            UUID personnelId = requirePersonnelId(authentication, "SERVICE_ADVISOR");
            visible = personnelId.equals(card.getServiceAdvisorId())
                    || personnelId.equals(card.getHandedOffBy());
        } else if (hasRole(authentication, "ROLE_TECHNICIAN")) {
            UUID technicianId = requirePersonnelId(authentication, "TECHNICIAN");
            visible = isHandedOffOrHistorical(card)
                    && (technicianId.equals(card.getLeadTechnicianId())
                    || technicianId.equals(card.getHelperTechnicianId())
                    || jobTaskRepository.existsByJobCardIdAndTechnicianId(id, technicianId));
        } else if (hasRole(authentication, "ROLE_FINANCE_CASHIER")) {
            visible = "PAYMENT_PENDING".equals(card.getStatus());
        } else {
            throw new BusinessException(HttpStatus.FORBIDDEN, "JOB_CARD_FORBIDDEN",
                    "Bạn không có quyền xem phiếu sửa chữa này.");
        }
        if (!visible) {
            throw new BusinessException(HttpStatus.NOT_FOUND, "JOB_CARD_NOT_FOUND",
                    "Không tìm thấy phiếu sửa chữa.");
        }
        return card;
    }

    private boolean isHandedOffOrHistorical(JobCard card) {
        if (card == null) {
            return false;
        }
        if (card.getHandedOffAt() != null) {
            return true;
        }
        String status = normalizeValue(card.getStatus());
        return "COMPLETED".equals(status) || "CLOSED".equals(status);
    }

    public List<JobCardChangeLog> getChangeLogs(UUID id, UUID customerId, Authentication authentication) {
        if (customerId != null) {
            get(id, customerId);
        } else {
            getVisibleToStaff(id, authentication);
        }
        return changeLogRepository.findByJobCardIdOrderByChangedAtAscIdAsc(id);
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
        if (List.of("COMPLETED", "CLOSED", "CANCELLED", "PAYMENT_PENDING", "INSPECTION_COMPLETED")
                .contains(jobCard.getStatus())) {
            throw new BusinessException(HttpStatus.CONFLICT, "JOB_CARD_INVALID_STATE",
                    "Không thể cập nhật Job Card đã kết thúc hoặc đang chờ thanh toán.");
        }
        if (request.foremanId() == null && request.intakeOdometer() == null
                && request.fuelLevel() == null && request.initialSymptoms() == null
                && request.resolution() == null && request.promisedAt() == null) {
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
            validateAndSyncIntakeOdometer(jobCard, request.intakeOdometer(), null);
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
        if (request.resolution() != null) {
            String resolution = request.resolution().trim().toUpperCase(java.util.Locale.ROOT);
            if (!Set.of("PENDING", "INSPECTION_ONLY", "REPAIR").contains(resolution)) {
                throw new BusinessException(HttpStatus.BAD_REQUEST, "INSPECTION_RESOLUTION_INVALID",
                        "resolution chỉ được là PENDING, INSPECTION_ONLY hoặc REPAIR.");
            }
            if (!Set.of("INTAKE", "INSPECTING", "QUOTED").contains(jobCard.getStatus())) {
                throw new BusinessException(HttpStatus.CONFLICT, "JOB_CARD_INVALID_STATE",
                        "Chỉ có thể cập nhật hướng xử lý trước khi thi công.");
            }
            if (!"PENDING".equals(resolution) && jobCard.getInspectionPackageCode() == null) {
                throw new BusinessException(HttpStatus.CONFLICT, "INSPECTION_PACKAGE_REQUIRED",
                        "Chỉ Job Card có gói kiểm tra mới nhận resolution INSPECTION_ONLY hoặc REPAIR.");
            }
            updateJobCardField(jobCard, "resolution", jobCard.getResolution(), resolution, changedBy);
            jobCard.setResolution(resolution);
            if (jobCard.getInspectionPackageCode() != null && inspectionCatalogService != null) {
                InspectionPackageQuoteResponse quote = inspectionCatalogService.quote(
                        jobCard.getInspectionPackageCode(),
                        new InspectionPackageQuoteRequest(readInspectionSystemCodes(jobCard), resolution));
                jobCard.setInspectionFeeQuoted(quote.base().add(quote.extra()));
                jobCard.setInspectionFeePayable(quote.payable());
            }
        }
        if (request.promisedAt() != null) {
            updateJobCardField(jobCard, "promised_at", jobCard.getPromisedAt(), request.promisedAt(), changedBy);
            jobCard.setPromisedAt(request.promisedAt());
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
        JobCard jobCard = jobCardRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND, "JOB_CARD_NOT_FOUND",
                        "Không tìm thấy phiếu sửa chữa."));
        if (status == null || status.isBlank()) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "JOB_CARD_INVALID_STATE",
                    "Trạng thái phiếu sửa chữa là bắt buộc.");
        }
        String normalizedStatus = status.toUpperCase(java.util.Locale.ROOT);
        if (!List.of("DRAFT", "INTAKE", "INSPECTING", "QUOTED", "CUSTOMER_APPROVED", "IN_PROGRESS",
                "WAITING_PARTS", "QC_PENDING", "QC_PASSED", "PAYMENT_PENDING", "INSPECTION_COMPLETED",
                "COMPLETED", "CLOSED", "CANCELLED").contains(normalizedStatus)) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "JOB_CARD_INVALID_STATE",
                    "Trạng thái phiếu sửa chữa không hợp lệ.");
        }
        boolean packageConsentTransition = "INTAKE".equals(jobCard.getStatus())
                && "CUSTOMER_APPROVED".equals(normalizedStatus)
                && isPackageOnlyReady(jobCard.getId());
        boolean policyPreapproval = "INTAKE".equals(jobCard.getStatus())
                && "CUSTOMER_APPROVED".equals(normalizedStatus)
                && isPolicyOnly(jobCard);
        if (!packageConsentTransition && !policyPreapproval) {
            validateTransition(jobCard.getStatus(), normalizedStatus);
        }
        if ("CANCELLED".equals(normalizedStatus)) {
            return cancel(id, "Hủy phiếu sửa chữa từ trạng thái chờ phụ tùng.", changedBy);
        }
        if ("QUOTED".equals(normalizedStatus)
                && ("INSPECTING".equals(jobCard.getStatus())
                        || "GENERAL_REPAIR".equals(jobCard.getServiceType())
                        || jobCard.getInspectionPackageCode() != null)) {
            boolean resultReady = jobCard.getInspectionPackageCode() != null
                    ? hasAcceptedCompleteInspectionReport(jobCard.getId())
                    : hasInspectionResult(jobCard.getId());
            if (!resultReady) {
                throw new BusinessException(HttpStatus.CONFLICT, "INSPECTION_RESULT_REQUIRED",
                        "Cần hoàn tất báo cáo kiểm tra và được Quản đốc nghiệm thu trước khi lập báo giá.");
            }
        }
        if ("INSPECTION_COMPLETED".equals(normalizedStatus)) {
            validateInspectionCompletion(jobCard);
        }
        if (Set.of("CUSTOMER_APPROVED", "WAITING_PARTS").contains(jobCard.getStatus())
                && "IN_PROGRESS".equals(normalizedStatus)) {
            boolean assignedAtVehicleLevel = jobCard.getLeadTechnicianId() != null
                    || jobCard.getHelperTechnicianId() != null;
            boolean hasDispatchedOrActiveTask = jobTaskRepository.findByJobCardId(id).stream()
                    .anyMatch(task -> Set.of("DISPATCHED", "IN_PROGRESS", "PAUSED", "FINISHED")
                            .contains(task.getStatus()));
            if (!assignedAtVehicleLevel && jobCard.getStartTime() == null && !hasDispatchedOrActiveTask) {
                throw new BusinessException(HttpStatus.CONFLICT, "DISPATCH_REQUIRED",
                        "Cần phân công kỹ thuật viên/khoang trước khi bắt đầu thi công.");
            }
        }
        if ("IN_PROGRESS".equals(normalizedStatus) && hasPendingApprovals(id)) {
            throw new BusinessException(HttpStatus.CONFLICT, "TASK_APPROVAL_PENDING",
                    "Không thể bắt đầu thi công khi còn hạng mục chờ khách hàng duyệt.");
        }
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
            List<JobTask> tasks = jobTaskRepository.findByJobCardId(id).stream()
                    .filter(task -> !"CANCELLED".equals(task.getStatus()))
                    .toList();
            if (tasks.isEmpty() || tasks.stream().anyMatch(task -> !"FINISHED".equals(task.getStatus()))
                    || hasPendingApprovals(id)) {
                throw new BusinessException(HttpStatus.CONFLICT, "JOB_CARD_INVALID_STATE",
                        "Không thể chuyển sang QC_PENDING khi còn hạng mục chưa hoàn thành.");
            }
        }
        if (Set.of("IN_PROGRESS", "QC_PENDING", "QC_PASSED").contains(normalizedStatus)) {
            requireApprovedQuotationIfNeeded(jobCard,
                    "QC_PASSED".equals(normalizedStatus)
                            ? "Không thể nghiệm thu QC ĐẠT khi phiếu sửa chữa chưa có báo giá được khách hàng duyệt."
                            : "Cần lập và được khách hàng duyệt báo giá trước khi thi công hoặc nghiệm thu QC.");
        }
        String oldStatus = jobCard.getStatus();
        jobCard.setStatus(normalizedStatus);
        if ("IN_PROGRESS".equals(normalizedStatus) && jobCard.getStartTime() == null) {
            jobCard.setStartTime(LocalDateTime.now(VIETNAM_ZONE));
        }
        if ("COMPLETED".equals(normalizedStatus) || "CLOSED".equals(normalizedStatus)
                || "INSPECTION_COMPLETED".equals(normalizedStatus)) {
            jobCard.setEndTime(LocalDateTime.now(VIETNAM_ZONE));
        }
        JobCard saved = jobCardRepository.save(jobCard);
        if (!normalizedStatus.equals(oldStatus)) {
            recordStatus(saved, normalizedStatus, policyPreapproval ? "POLICY_PREAPPROVED" : changedBy);
            if (policyPreapproval) {
                recordChange(saved, null, "POLICY_PREAPPROVED", "billing_mode",
                        saved.getBillingMode(), saved.getBillingMode(),
                        "Chấp thuận trước luồng Job Card chỉ thanh toán theo chính sách.", changedBy);
            }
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

    @Transactional
    public String advanceStatusFromTaskProgress(UUID id, String changedBy) {
        return advanceStatusFromTaskProgress(id, changedBy, null);
    }

    @Transactional
    public String advanceStatusFromTaskProgress(UUID id, String changedBy, String taskType) {
        JobCard card = jobCardRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND, "JOB_CARD_NOT_FOUND",
                        "Không tìm thấy phiếu sửa chữa."));
        List<JobTask> activeTasks = jobTaskRepository.findByJobCardId(id).stream()
                .filter(task -> !"CANCELLED".equals(task.getStatus()))
                .toList();
        if (activeTasks.isEmpty()) {
            return card.getStatus();
        }

        String nextStatus = null;
        boolean inspectionFlow = card.getInspectionPackageCode() != null
                || "INSPECTION_ONLY".equals(card.getResolution())
                || "GENERAL_REPAIR".equals(card.getServiceType());
        boolean hasNonDiagnosisTask = activeTasks.stream()
                .anyMatch(task -> !"DIAGNOSIS".equals(task.getTaskType()));
        boolean hasFinishedNonDiagnosisTask = activeTasks.stream()
                .anyMatch(task -> !"DIAGNOSIS".equals(task.getTaskType()) && "FINISHED".equals(task.getStatus()));
        boolean hasInProgressNonDiagnosisTask = activeTasks.stream()
                .anyMatch(task -> !"DIAGNOSIS".equals(task.getTaskType()) && "IN_PROGRESS".equals(task.getStatus()));
        if (inspectionFlow && "DIAGNOSIS".equals(taskType)
                && "INTAKE".equals(card.getStatus())
                && activeTasks.stream().anyMatch(task -> "DIAGNOSIS".equals(task.getTaskType())
                        && "IN_PROGRESS".equals(task.getStatus()))) {
            nextStatus = "INSPECTING";
        } else if (activeTasks.stream().allMatch(task -> "FINISHED".equals(task.getStatus()))
                && (!inspectionFlow || hasFinishedNonDiagnosisTask)
                && Set.of("INTAKE", "CUSTOMER_APPROVED", "IN_PROGRESS").contains(card.getStatus())) {
            nextStatus = "QC_PENDING";
        } else if ((hasInProgressNonDiagnosisTask
                        || (!inspectionFlow && activeTasks.stream().anyMatch(task -> "IN_PROGRESS".equals(task.getStatus()))))
                && Set.of("INTAKE", "CUSTOMER_APPROVED").contains(card.getStatus())) {
            nextStatus = "IN_PROGRESS";
        }
        if (nextStatus == null || nextStatus.equals(card.getStatus())) {
            return card.getStatus();
        }
        if ("IN_PROGRESS".equals(nextStatus) && hasPendingApprovals(id)) {
            throw new BusinessException(HttpStatus.CONFLICT, "TASK_APPROVAL_PENDING",
                    "Không thể bắt đầu thi công khi còn hạng mục chờ khách hàng duyệt.");
        }
        if (Set.of("IN_PROGRESS", "QC_PENDING").contains(nextStatus) && hasNonDiagnosisTask) {
            requireApprovedQuotationIfNeeded(card, activeTasks,
                    "Cần lập và được khách hàng duyệt báo giá trước khi thi công hoặc chuyển nghiệm thu QC.");
        }

        card.setStatus(nextStatus);
        if ("IN_PROGRESS".equals(nextStatus) && card.getStartTime() == null) {
            card.setStartTime(LocalDateTime.now(VIETNAM_ZONE));
        }
        JobCard saved = jobCardRepository.save(card);
        recordStatus(saved, nextStatus, changedBy);
        if ("IN_PROGRESS".equals(nextStatus)) {
            issueApprovedPartsBestEffort(saved);
        } else if ("QC_PENDING".equals(nextStatus)) {
            publishQcStatusEvent(saved, changedBy, nextStatus);
        }
        return saved.getStatus();
    }

    @Transactional
    public JobCard markQcPassed(JobCard card, String changedBy) {
        if (!"QC_PENDING".equals(card.getStatus())) {
            throw new BusinessException(HttpStatus.CONFLICT, "JOB_CARD_INVALID_STATE",
                    "Chỉ có thể chuyển Job Card sang QC_PASSED khi đang QC_PENDING.");
        }
        requireApprovedQuotationIfNeeded(card,
                "Không thể nghiệm thu QC ĐẠT khi phiếu sửa chữa chưa có báo giá được khách hàng duyệt.");
        card.setStatus("QC_PASSED");
        JobCard saved = jobCardRepository.save(card);
        recordStatus(saved, "QC_PASSED", changedBy);
        publishQcStatusEvent(saved, changedBy, "QC_PASSED");
        return saved;
    }

    @Transactional
    public JobCard markQcFailed(JobCard card, String failureReason, String changedBy) {
        if (!"QC_PENDING".equals(card.getStatus())) {
            throw new BusinessException(HttpStatus.CONFLICT, "JOB_CARD_INVALID_STATE",
                    "Chỉ có thể chuyển Job Card về sửa lại khi đang QC_PENDING.");
        }
        String normalizedReason = failureReason == null ? null : failureReason.trim();
        if (normalizedReason == null || normalizedReason.isBlank() || normalizedReason.length() > 1000) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "QC_FAILURE_REASON_REQUIRED",
                    "Cần ghi rõ lý do QC không đạt, tối đa 1000 ký tự.");
        }
        card.setStatus("IN_PROGRESS");
        JobCard saved = jobCardRepository.save(card);
        recordStatus(saved, "IN_PROGRESS", changedBy);
        recordChange(saved, null, "QC_FAILED_REWORK", "status",
                "QC_PENDING", "IN_PROGRESS", normalizedReason, changedBy);
        publishQcStatusEvent(saved, changedBy, "IN_PROGRESS");
        return saved;
    }

    @Transactional
    public JobCardDispatchResponse dispatch(UUID id, JobCardDispatchRequest request, String changedBy) {
        JobCard card = jobCardRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND, "JOB_CARD_NOT_FOUND",
                        "Không tìm thấy phiếu sửa chữa."));
        if (request == null || request.leadTechnicianId() == null) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "DISPATCH_TECHNICIAN_REQUIRED",
                    "Cần chỉ định kỹ thuật viên chính.");
        }
        if (request.leadTechnicianId().equals(request.helperTechnicianId())) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "DISPATCH_TECHNICIANS_MUST_DIFFER",
                    "Kỹ thuật viên chính và phụ phải là hai người khác nhau.");
        }
        if (!Set.of("INTAKE", "INSPECTING", "CUSTOMER_APPROVED", "IN_PROGRESS", "WAITING_PARTS")
                .contains(card.getStatus())) {
            throw new BusinessException(HttpStatus.CONFLICT, "JOB_CARD_INVALID_STATE",
                    "Chỉ có thể điều phối Job Card đang tiếp nhận, đã duyệt hoặc đang thi công.");
        }
        boolean quotePending = serviceQuotationRepository.findByJobCardId(id).stream()
                .anyMatch(quotation -> quotation.isCurrent()
                        && Set.of("SENT_TO_CUSTOMER", "PARTIALLY_APPROVED").contains(quotation.getStatus()));
        if (quotePending) {
            throw new BusinessException(HttpStatus.CONFLICT, "JOB_CARD_QUOTATION_LOCKED",
                    "Không thể điều phối khi báo giá đang chờ khách hàng quyết định.");
        }
        boolean warrantyApproved = isWarrantyClaimApproved(card);

        Map<UUID, WorkshopPersonnel> lockedTechnicians = new HashMap<>();
        java.util.stream.Stream.of(request.leadTechnicianId(), request.helperTechnicianId())
                .filter(java.util.Objects::nonNull)
                .sorted()
                .forEach(technicianId -> lockedTechnicians.put(
                        technicianId, lockActiveTechnician(technicianId)));
        WorkshopPersonnel lead = lockedTechnicians.get(request.leadTechnicianId());
        WorkshopPersonnel helper = request.helperTechnicianId() == null
                ? null : lockedTechnicians.get(request.helperTechnicianId());
        List<ServiceBay> lockedBays = request.bayId() == null
                ? serviceBayRepository.lockActiveBays()
                : serviceBayRepository.findActiveByIdForUpdate(request.bayId())
                        .map(List::of)
                        .orElseThrow(() -> new BusinessException(HttpStatus.BAD_REQUEST, "SERVICE_BAY_INVALID",
                                "Khoang sửa chữa không tồn tại hoặc không hoạt động."));
        ServiceBay bay = lockedBays.stream()
                .filter(candidate -> request.bayId() == null
                        || candidate.getId().equals(request.bayId()))
                .sorted(Comparator.comparing(candidate -> !candidate.getId().equals(card.getPrimaryBayId())))
                .filter(candidate -> isBayAvailable(candidate.getId(), id))
                .findFirst()
                .orElseThrow(() -> new BusinessException(HttpStatus.CONFLICT, "SERVICE_BAY_BUSY",
                        request.bayId() == null
                                ? "Không còn khoang sửa chữa trống."
                                : "Khoang sửa chữa đang được xe khác sử dụng."));

        ensureTechnicianAvailable(lead.getId(), id);
        if (helper != null) {
            ensureTechnicianAvailable(helper.getId(), id);
        }

        List<JobTask> tasks = jobTaskRepository.findByJobCardIdForUpdate(id);
        List<JobCardDispatchResponse.SkippedJobTask> skipped = new ArrayList<>();
        List<JobTask> dispatched = new ArrayList<>();
        for (JobTask task : tasks) {
            if (!List.of("PENDING", "DISPATCHED").contains(task.getStatus())) {
                continue;
            }
            if (Set.of("PENDING_APPROVAL", "REJECTED").contains(task.getApprovalStatus())) {
                skipped.add(new JobCardDispatchResponse.SkippedJobTask(
                        task.getId(), task.getTaskName(), task.getApprovalStatus()));
                continue;
            }
            if ("WARRANTY".equals(task.getBillingParty()) && !warrantyApproved) {
                skipped.add(new JobCardDispatchResponse.SkippedJobTask(
                        task.getId(), task.getTaskName(), "WARRANTY_CLAIM_NOT_APPROVED"));
                continue;
            }
            if (!Set.of("NOT_REQUIRED", "APPROVED").contains(task.getApprovalStatus())) {
                continue;
            }
            task.setTechnicianId(lead.getId());
            task.setBayId(bay.getId());
            task.setStatus("DISPATCHED");
            task.setUpdatedAt(OffsetDateTime.now(VIETNAM_ZONE));
            dispatched.add(task);
        }
        if (!dispatched.isEmpty()) {
            jobTaskRepository.saveAll(dispatched);
        }
        card.setPrimaryBayId(bay.getId());
        card.setLeadTechnicianId(lead.getId());
        card.setHelperTechnicianId(helper == null ? null : helper.getId());
        jobCardRepository.save(card);
        for (JobTask task : dispatched) {
            ServiceProgressEvent event = new ServiceProgressEvent("NEW_TASK_DISPATCHED",
                    TaskProgressPayload.from(task),
                    changedBy == null || changedBy.isBlank() ? "system" : changedBy,
                    OffsetDateTime.now(VIETNAM_ZONE).toString(), "DISPATCHED");
            ServiceProgressEvents.publishAfterCommit(messagingTemplate, event);
        }
        return new JobCardDispatchResponse(card.getId(), bay.getId(), bay.getBayNumber(),
                lead.getId(), lead.getFullName(), helper == null ? null : helper.getId(),
                helper == null ? null : helper.getFullName(), dispatched.size(), List.copyOf(skipped));
    }

    private WorkshopPersonnel lockActiveTechnician(UUID technicianId) {
        WorkshopPersonnel technician = workshopPersonnelRepository.findByIdForUpdate(technicianId)
                .orElseThrow(() -> new BusinessException(HttpStatus.BAD_REQUEST, "TECHNICIAN_INVALID",
                        "Kỹ thuật viên không tồn tại trong xưởng."));
        if (!technician.isActive() || !"TECHNICIAN".equalsIgnoreCase(technician.getRoleCode())) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "TECHNICIAN_INVALID",
                    "Kỹ thuật viên không hoạt động hoặc sai vai trò.");
        }
        return technician;
    }

    private static final List<String> ACTIVE_RESOURCE_JOB_CARD_STATUSES =
            List.of("IN_PROGRESS", "QC_PENDING", "QC_PASSED");

    private void ensureTechnicianAvailable(UUID technicianId, UUID currentJobCardId) {
        boolean busyOnHelperJobCard = jobCardRepository
                .findByLeadTechnicianIdOrHelperTechnicianId(technicianId, technicianId).stream()
                .anyMatch(other -> other != null
                        && !currentJobCardId.equals(other.getId())
                        && technicianId.equals(other.getHelperTechnicianId())
                        && !Set.of("COMPLETED", "CLOSED", "CANCELLED", "INSPECTION_COMPLETED", "PAYMENT_PENDING")
                                .contains(other.getStatus()));
        if (jobTaskRepository.existsByTechnicianIdAndStatusInAndJobCardIdNot(
                    technicianId, List.of("DISPATCHED", "IN_PROGRESS", "PAUSED"), currentJobCardId)
                || jobCardRepository.countActiveJobCardsUsingTechnician(
                    technicianId, currentJobCardId, ACTIVE_RESOURCE_JOB_CARD_STATUSES) > 0
                || busyOnHelperJobCard) {
            throw new BusinessException(HttpStatus.CONFLICT, "TECHNICIAN_BUSY",
                    "Kỹ thuật viên đang được điều phối cho xe khác.");
        }
    }

    private boolean isBayAvailable(Short bayId, UUID currentJobCardId) {
        return !jobTaskRepository.existsByBayIdAndStatusInAndJobCardIdNot(
                    bayId, List.of("DISPATCHED", "IN_PROGRESS", "PAUSED"), currentJobCardId)
                && jobCardRepository.countActiveJobCardsUsingBay(
                    bayId, currentJobCardId, ACTIVE_RESOURCE_JOB_CARD_STATUSES) == 0;
    }

    private UUID resolveHandedOffBy(String actor, UUID fallback, Authentication authentication) {
        if (workshopPersonnelRepository == null || actor == null || actor.isBlank()) {
            return fallback;
        }
        if (authentication != null) {
            return WorkshopPersonnelIdentity.findActive(authentication, workshopPersonnelRepository)
                    .map(WorkshopPersonnel::getId)
                    .orElse(fallback);
        }
        try {
            WorkshopPersonnel personnel = workshopPersonnelRepository.findById(UUID.fromString(actor)).orElse(null);
            if (personnel != null && personnel.isActive()) {
                return personnel.getId();
            }
        } catch (IllegalArgumentException ignored) {
            // Login names resolve through the active personnel record below.
        }
        return workshopPersonnelRepository.findByLoginUsernameAndActiveTrue(actor)
                .map(WorkshopPersonnel::getId)
                .orElse(fallback);
    }

    private UUID requirePersonnelId(Authentication authentication, String roleCode) {
        return WorkshopPersonnelIdentity.findActive(authentication, roleCode, workshopPersonnelRepository)
                .map(WorkshopPersonnel::getId)
                .orElseThrow(() -> new BusinessException(HttpStatus.FORBIDDEN, "JOB_CARD_FORBIDDEN",
                        "Tài khoản chưa được liên kết với nhân sự Workshop đang hoạt động."));
    }

    private boolean hasRole(Authentication authentication, String role) {
        return authentication != null && authentication.isAuthenticated()
                && authentication.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .anyMatch(role::equals);
    }

    private boolean hasAnyRole(Authentication authentication, Set<String> roles) {
        return roles.stream().anyMatch(role -> hasRole(authentication, role));
    }

    private void publishQcStatusEvent(JobCard jobCard, String changedBy, String status) {
        JobTask task = jobTaskRepository.findByJobCardId(jobCard.getId()).stream()
                .filter(candidate -> !"CANCELLED".equals(candidate.getStatus()))
                .findFirst().orElse(null);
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
        List<ServiceQuotation> allQuotations = serviceQuotationRepository.findByJobCardId(jobCard.getId());
        List<ServiceQuotation> approvedQuotations = (allQuotations == null || allQuotations.isEmpty())
                ? serviceQuotationRepository.findByJobCardIdAndStatus(jobCard.getId(), "APPROVED")
                : allQuotations.stream()
                        .filter(q -> q != null && Set.of("APPROVED", "PARTIALLY_APPROVED").contains(q.getStatus()))
                        .toList();
        ServiceQuotation quotation = approvedQuotations.stream()
                .max(Comparator.comparing(ServiceQuotation::getQuotationVersion,
                        Comparator.nullsFirst(Comparator.naturalOrder())))
                .orElse(null);
        if (quotation != null && hasReservedPartItems(quotation)) {
            try {
                List<QuotationPart> parts = objectMapper.readValue(quotation.getPartsItems(),
                        objectMapper.getTypeFactory().constructCollectionType(List.class, QuotationPart.class));
                List<JobTask> tasks = jobTaskRepository == null
                        ? List.of() : jobTaskRepository.findByJobCardId(jobCard.getId());
                List<QuotationPart> reservableParts = QuotationLineEligibility.reservableParts(parts, tasks);
                if (!reservableParts.isEmpty()) {
                    List<PartsIssueItemDTO> items = aggregateIssueItems(reservableParts.stream()
                            .map(part -> new PartsIssueItemDTO(part.getPartNumber(), part.getQuantity()))
                            .toList());
                    if (!items.isEmpty()) {
                        UUID requestId = UUID.nameUUIDFromBytes(
                                (jobCard.getId() + ":" + quotation.getId() + ":" + quotation.getQuotationVersion())
                                        .getBytes(java.nio.charset.StandardCharsets.UTF_8));
                        partsClient.issueParts(jobCard.getId(), new PartsIssueRequest(requestId, quotation.getId(),
                                quotation.getQuotationVersion(), items, "Xuất vật tư cho job card", null));
                    }
                }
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
        issuePolicyPartsBestEffort(jobCard);
        issuePreDeliveryAccessoryPartsBestEffort(jobCard);
    }

    private void issuePreDeliveryAccessoryPartsBestEffort(JobCard jobCard) {
        if (partsClient == null || preDeliveryPartsLinkRepository == null || jobCard == null || jobCard.getId() == null) {
            return;
        }
        List<com.mekong.workshop.entity.PreDeliveryPartsLink> activeReservations =
                preDeliveryPartsLinkRepository.findByJobCardIdAndResourceTypeAndResourceStatus(
                        jobCard.getId(), "RESERVATION", "ACTIVE");
        if (activeReservations == null || activeReservations.isEmpty()) {
            return;
        }
        Map<String, List<com.mekong.workshop.entity.PreDeliveryPartsLink>> grouped = new LinkedHashMap<>();
        for (com.mekong.workshop.entity.PreDeliveryPartsLink link : activeReservations) {
            if (link == null || link.getSalesRequestId() == null) {
                continue;
            }
            int version = link.getQuotationVersion() != null
                    ? link.getQuotationVersion()
                    : (link.getRequestVersion() != null ? link.getRequestVersion() : 1);
            String key = link.getSalesRequestId() + ":" + version;
            grouped.computeIfAbsent(key, ignored -> new ArrayList<>()).add(link);
        }
        for (List<com.mekong.workshop.entity.PreDeliveryPartsLink> links : grouped.values()) {
            com.mekong.workshop.entity.PreDeliveryPartsLink sample = links.get(0);
            UUID salesRequestId = sample.getSalesRequestId();
            int version = sample.getQuotationVersion() != null
                    ? sample.getQuotationVersion()
                    : (sample.getRequestVersion() != null ? sample.getRequestVersion() : 1);
            List<PartsIssueItemDTO> items = aggregateIssueItems(links.stream()
                    .map(link -> new PartsIssueItemDTO(link.getPartNumber(), link.getQuantity()))
                    .toList());
            if (items.isEmpty()) {
                continue;
            }
            UUID requestId = UUID.nameUUIDFromBytes(
                    ("pre-delivery-issue:" + jobCard.getId() + ":" + salesRequestId + ":" + version)
                            .getBytes(java.nio.charset.StandardCharsets.UTF_8));
            try {
                partsClient.issueParts(jobCard.getId(), new PartsIssueRequest(
                        requestId, salesRequestId, version, items,
                        "Xuất phụ kiện trước bàn giao cho job card", null));
            } catch (org.springframework.web.server.ResponseStatusException exception) {
                if (exception.getStatusCode().value() == HttpStatus.SERVICE_UNAVAILABLE.value()) {
                    org.slf4j.LoggerFactory.getLogger(JobCardService.class)
                            .warn("Pre-delivery accessory parts issue unavailable for job card {}", jobCard.getId(), exception);
                    return;
                }
                throw exception;
            }
        }
    }

    private List<PartsIssueItemDTO> aggregateIssueItems(List<PartsIssueItemDTO> rawItems) {
        if (rawItems == null || rawItems.isEmpty()) {
            return List.of();
        }
        Map<String, Integer> quantityByNormalizedCode = new LinkedHashMap<>();
        Map<String, String> originalCodeByNormalized = new LinkedHashMap<>();
        for (PartsIssueItemDTO item : rawItems) {
            if (item == null || item.partNumber() == null || item.partNumber().isBlank()
                    || item.quantity() == null || item.quantity() <= 0) {
                continue;
            }
            String trimmed = item.partNumber().trim();
            String normalized = trimmed.toUpperCase(java.util.Locale.ROOT);
            originalCodeByNormalized.putIfAbsent(normalized, trimmed);
            quantityByNormalizedCode.merge(normalized, item.quantity(), Integer::sum);
        }
        return quantityByNormalizedCode.entrySet().stream()
                .map(entry -> new PartsIssueItemDTO(
                        originalCodeByNormalized.get(entry.getKey()), entry.getValue()))
                .toList();
    }

    private void issuePolicyPartsBestEffort(JobCard jobCard) {
        if (partsClient == null || !hasPolicyContext(jobCard)) {
            return;
        }
        try {
            UUID policyQuotationId = policyPartsQuotationId(jobCard.getId());
            List<PartsJobCardItemResponse> parts =
                    partsClient.getJobCardParts(jobCard.getId(), policyQuotationId, 1);
            if ((parts == null || parts.isEmpty())
                    && !"MIXED".equalsIgnoreCase(normalizeValue(jobCard.getBillingMode()))) {
                parts = partsClient.getJobCardParts(jobCard.getId());
            }
            if (parts == null || parts.isEmpty()) {
                return;
            }
            List<PartsIssueItemDTO> pendingItems = aggregateIssueItems(parts.stream()
                    .filter(item -> item != null && item.partNumber() != null && !item.partNumber().isBlank())
                    .filter(item -> !Set.of("RETURNED", "RELEASED", "CANCELLED").contains(
                            item.status() == null ? "" : item.status().trim().toUpperCase(java.util.Locale.ROOT)))
                    .map(item -> {
                        int requested = item.quantityRequested() == null ? 0 : item.quantityRequested();
                        int issued = item.quantityIssued() == null ? 0 : item.quantityIssued();
                        return new PartsIssueItemDTO(item.partNumber().trim(), requested - issued);
                    })
                    .filter(item -> item.quantity() != null && item.quantity() > 0)
                    .toList());
            if (pendingItems.isEmpty()) {
                return;
            }
            UUID requestId = UUID.nameUUIDFromBytes(
                    ("policy-issue:" + jobCard.getId() + ":" + pendingItems.stream()
                            .map(item -> item.partNumber() + "x" + item.quantity())
                            .collect(java.util.stream.Collectors.joining(",")))
                            .getBytes(java.nio.charset.StandardCharsets.UTF_8));
            partsClient.issueParts(jobCard.getId(), new PartsIssueRequest(
                    requestId, policyQuotationId, 1, pendingItems,
                    "Xuất phụ tùng chính sách bảo hành/triệu hồi", null));
        } catch (org.springframework.web.server.ResponseStatusException exception) {
            if (exception.getStatusCode().value() == HttpStatus.SERVICE_UNAVAILABLE.value()) {
                org.slf4j.LoggerFactory.getLogger(JobCardService.class)
                        .warn("Policy parts issue unavailable for job card {}", jobCard.getId(), exception);
                return;
            }
            throw exception;
        }
    }

    @Transactional
    public void reservePolicyParts(UUID jobCardId, PolicyPartsRequest request, String changedBy) {
        JobCard jobCard = lockActivePolicyJobCard(jobCardId);
        List<PartsReservationItemDTO> items = resolveAndValidatePolicyPartItems(jobCard, request);
        String notes = request != null && request.notes() != null && !request.notes().isBlank()
                ? request.notes().trim() : "Giữ chỗ phụ tùng bảo hành/triệu hồi";
        partsClient.reserveParts(jobCardId, new PartsReservationRequest(
                policyPartsQuotationId(jobCardId), 1, items, notes));
        recordChange(jobCard, null, "POLICY_PARTS_RESERVED", "policy_parts",
                null, Integer.toString(items.size()), notes, changedBy);
    }

    @Transactional
    public void issuePolicyParts(UUID jobCardId, PolicyPartsRequest request, String changedBy) {
        JobCard jobCard = lockActivePolicyJobCard(jobCardId);
        List<PartsReservationItemDTO> items = resolveAndValidatePolicyPartItems(jobCard, request);
        List<PartsIssueItemDTO> issueItems = aggregateIssueItems(items.stream()
                .map(item -> new PartsIssueItemDTO(item.partNumber(), item.quantity()))
                .toList());
        String notes = request != null && request.notes() != null && !request.notes().isBlank()
                ? request.notes().trim() : "Xuất kho phụ tùng bảo hành/triệu hồi";
        UUID requestId = UUID.nameUUIDFromBytes(
                ("policy-manual-issue:" + jobCardId + ":" + issueItems.stream()
                        .map(item -> item.partNumber() + "x" + item.quantity())
                        .collect(java.util.stream.Collectors.joining(",")))
                        .getBytes(java.nio.charset.StandardCharsets.UTF_8));
        partsClient.issueParts(jobCardId, new PartsIssueRequest(
                requestId, policyPartsQuotationId(jobCardId), 1, issueItems, notes, null));
        recordChange(jobCard, null, "POLICY_PARTS_ISSUED", "policy_parts",
                null, Integer.toString(issueItems.size()), notes, changedBy);
    }

    private JobCard lockActivePolicyJobCard(UUID jobCardId) {
        JobCard jobCard = jobCardRepository.findByIdForUpdate(jobCardId)
                .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND, "JOB_CARD_NOT_FOUND",
                        "Không tìm thấy phiếu sửa chữa."));
        if (List.of("COMPLETED", "CLOSED", "CANCELLED", "PAYMENT_PENDING", "INSPECTION_COMPLETED")
                .contains(jobCard.getStatus())) {
            throw new BusinessException(HttpStatus.CONFLICT, "JOB_CARD_INVALID_STATE",
                    "Không thể giữ chỗ hoặc xuất phụ tùng chính sách ở trạng thái hiện tại.");
        }
        if (!hasPolicyContext(jobCard)) {
            throw new BusinessException(HttpStatus.UNPROCESSABLE_ENTITY, "POLICY_PARTS_NOT_APPLICABLE",
                    "Phiếu sửa chữa không có hạng mục bảo hành hoặc triệu hồi.");
        }
        return jobCard;
    }

    private boolean hasPolicyContext(JobCard jobCard) {
        if (jobCard.getRecallCampaignId() != null || jobCard.getWarrantyClaimId() != null
                || Set.of("WARRANTY_ONLY", "RECALL_ONLY", "MIXED")
                        .contains(normalizeValue(jobCard.getBillingMode()))) {
            return true;
        }
        return jobTaskRepository != null && jobTaskRepository.findByJobCardId(jobCard.getId()).stream()
                .anyMatch(QuotationLineEligibility::isPolicyTask);
    }

    private List<PartsReservationItemDTO> resolveAndValidatePolicyPartItems(
            JobCard jobCard, PolicyPartsRequest request) {
        List<PartsReservationItemDTO> rawItems = request == null || request.items() == null
                ? List.of() : request.items();
        if (rawItems.isEmpty() && jobCard.getRecallCampaignId() != null && recallCampaignRepository != null) {
            String requiredPart = recallCampaignRepository.findById(jobCard.getRecallCampaignId())
                    .map(com.mekong.workshop.entity.RecallCampaignEntity::getRequiredPartCode)
                    .orElse(null);
            if (requiredPart != null && !requiredPart.isBlank()) {
                rawItems = List.of(new PartsReservationItemDTO(requiredPart.trim(), 1));
            }
        }
        if (rawItems.isEmpty()) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "POLICY_PARTS_REQUIRED",
                    "Cần cung cấp danh sách phụ tùng bảo hành/triệu hồi.");
        }
        List<PartsReservationItemDTO> validated = new java.util.ArrayList<>();
        for (PartsReservationItemDTO item : rawItems) {
            if (item == null || item.partNumber() == null || item.partNumber().isBlank()
                    || item.quantity() == null || item.quantity() <= 0) {
                throw new BusinessException(HttpStatus.BAD_REQUEST, "POLICY_PARTS_INVALID",
                        "Mỗi phụ tùng cần mã hàng và số lượng lớn hơn 0.");
            }
            String partNumber = item.partNumber().trim();
            PartsCatalogItemDTO catalogItem = partsClient.getPartCatalogItem(partNumber);
            if (catalogItem == null || catalogItem.partNumber() == null || catalogItem.status() == null) {
                throw new BusinessException(HttpStatus.BAD_GATEWAY, "PARTS_CATALOG_INVALID_RESPONSE",
                        "Parts service trả về thông tin phụ tùng không hợp lệ.");
            }
            if (!"ACTIVE".equalsIgnoreCase(catalogItem.status())) {
                throw new BusinessException(HttpStatus.UNPROCESSABLE_ENTITY, "PART_NOT_ACTIVE",
                        "Phụ tùng " + catalogItem.partNumber() + " đã ngừng kinh doanh.");
            }
            validated.add(new PartsReservationItemDTO(catalogItem.partNumber(), item.quantity()));
        }
        return validated;
    }

    private UUID policyPartsQuotationId(UUID jobCardId) {
        return UUID.nameUUIDFromBytes(("policy-parts:" + jobCardId)
                .getBytes(java.nio.charset.StandardCharsets.UTF_8));
    }

    @Transactional
    public JobCard cancel(UUID id, String reason, String changedBy) {
        JobCard jobCard = jobCardRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND, "JOB_CARD_NOT_FOUND",
                        "Không tìm thấy phiếu sửa chữa."));
        if (List.of("COMPLETED", "CLOSED", "CANCELLED", "PAYMENT_PENDING", "INSPECTION_COMPLETED")
                .contains(jobCard.getStatus())) {
            throw new BusinessException(HttpStatus.CONFLICT, "JOB_CARD_INVALID_STATE",
                    "Không thể hủy phiếu sửa chữa ở trạng thái hiện tại.");
        }
        List<JobTask> tasks = jobTaskRepository.findByJobCardIdForUpdate(id);
        if (tasks.stream().anyMatch(task -> "FINISHED".equals(task.getStatus()))) {
            throw new BusinessException(HttpStatus.CONFLICT, "JOB_CARD_HAS_FINISHED_TASKS",
                    "Không thể hủy Job Card đã có hạng mục hoàn thành.");
        }
        String cancelReason = reason == null || reason.isBlank() ? "Job card cancelled" : reason.trim();
        // Preflight check backorders BEFORE performing any mutation on parts-service (BLK-P7)
        List<PartsBackorderResponse> backorders = partsClient == null
                ? List.of() : partsClient.getBackorders(id);
        validateBackordersCancellable(backorders);

        List<ServiceQuotation> quotations = serviceQuotationRepository.findByJobCardIdForUpdate(id);
        boolean quotationReleased = false;
        for (ServiceQuotation quotation : quotations) {
            if (quotation.getPartsReservedAt() != null && hasReservedPartItems(quotation)) {
                partsClient.releaseParts(id, new PartsReleaseRequest(
                        quotation.getId(),
                        quotation.getQuotationVersion(),
                        "JOB_CARD_CANCELLED",
                        cancelReason));
                quotation.setPartsReservedAt(null);
                quotationReleased = true;
            }
            if (quotation.isCurrent()) {
                quotation.setCurrent(false);
            }
        }
        boolean accessoryReleased = releasePreDeliveryAccessoryPartsForJobCard(id, cancelReason);
        if (partsClient != null && hasPolicyContext(jobCard)) {
            UUID policyQuotationId = policyPartsQuotationId(id);
            List<PartsJobCardItemResponse> jobCardParts =
                    partsClient.getJobCardParts(id, policyQuotationId, 1);
            if ((jobCardParts == null || jobCardParts.isEmpty()) && !quotationReleased && !accessoryReleased) {
                jobCardParts = partsClient.getJobCardParts(id);
            }
            boolean hasUnissuedPolicyParts = jobCardParts != null && jobCardParts.stream()
                    .anyMatch(item -> item != null
                            && !Set.of("RETURNED", "RELEASED", "CANCELLED").contains(
                                    item.status() == null ? "" : item.status().trim().toUpperCase(java.util.Locale.ROOT))
                            && item.quantityRequested() != null && item.quantityRequested() > 0
                            && (item.quantityIssued() == null || item.quantityIssued() == 0));
            if (hasUnissuedPolicyParts) {
                partsClient.releaseParts(id, new PartsReleaseRequest(
                        policyQuotationId, 1, "JOB_CARD_CANCELLED", cancelReason));
            }
        }
        releaseAndCancelBackordersForJobCard(id, backorders, cancelReason);
        if (!quotations.isEmpty()) {
            serviceQuotationRepository.saveAll(quotations);
        }
        if (jobCard.getWarrantyClaimId() != null && warrantyClaimRepository != null) {
            warrantyClaimRepository.findByIdForUpdate(jobCard.getWarrantyClaimId())
                    .or(() -> warrantyClaimRepository.findById(jobCard.getWarrantyClaimId()))
                    .ifPresent(claim -> {
                        if (id.equals(claim.getJobCardId())) {
                            claim.setJobCardId(null);
                            warrantyClaimRepository.save(claim);
                        }
                    });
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

    private boolean releasePreDeliveryAccessoryPartsForJobCard(UUID jobCardId, String cancelReason) {
        if (partsClient == null || preDeliveryPartsLinkRepository == null) {
            return false;
        }
        List<com.mekong.workshop.entity.PreDeliveryPartsLink> activeReservations =
                preDeliveryPartsLinkRepository.findByJobCardIdAndResourceTypeAndResourceStatus(
                        jobCardId, "RESERVATION", "ACTIVE");
        if (activeReservations == null || activeReservations.isEmpty()) {
            return false;
        }
        Map<String, List<com.mekong.workshop.entity.PreDeliveryPartsLink>> grouped = new LinkedHashMap<>();
        for (com.mekong.workshop.entity.PreDeliveryPartsLink link : activeReservations) {
            if (link == null || link.getSalesRequestId() == null) {
                continue;
            }
            int version = link.getQuotationVersion() != null
                    ? link.getQuotationVersion()
                    : (link.getRequestVersion() != null ? link.getRequestVersion() : 1);
            grouped.computeIfAbsent(link.getSalesRequestId() + ":" + version, ignored -> new ArrayList<>()).add(link);
        }
        boolean releasedAny = false;
        OffsetDateTime now = OffsetDateTime.now(VIETNAM_ZONE);
        for (List<com.mekong.workshop.entity.PreDeliveryPartsLink> links : grouped.values()) {
            com.mekong.workshop.entity.PreDeliveryPartsLink sample = links.get(0);
            int version = sample.getQuotationVersion() != null
                    ? sample.getQuotationVersion()
                    : (sample.getRequestVersion() != null ? sample.getRequestVersion() : 1);
            partsClient.releaseParts(jobCardId, new PartsReleaseRequest(
                    sample.getSalesRequestId(), version, "JOB_CARD_CANCELLED", cancelReason));
            for (com.mekong.workshop.entity.PreDeliveryPartsLink link : links) {
                link.setResourceStatus("RELEASED");
                link.setUpdatedAt(now);
            }
            releasedAny = true;
        }
        if (releasedAny) {
            preDeliveryPartsLinkRepository.saveAll(activeReservations);
        }
        return releasedAny;
    }

    private void validateBackordersCancellable(List<PartsBackorderResponse> backorders) {
        if (backorders == null || backorders.isEmpty()) {
            return;
        }
        for (PartsBackorderResponse backorder : backorders) {
            if (backorder == null) {
                continue;
            }
            String status = backorder.orderStatus() == null
                    ? "" : backorder.orderStatus().trim().toUpperCase(java.util.Locale.ROOT);
            if ("CANCELLED".equals(status)
                    || "DRAFT".equals(status)
                    || "ORDERED_FACTORY".equals(status)
                    || "RECEIVED".equals(status)
                    || "PARTIALLY_RECEIVED".equals(status)) {
                continue;
            }
            if ("IN_TRANSIT".equals(status)) {
                throw new BusinessException(HttpStatus.CONFLICT, "BACKORDER_IN_TRANSIT",
                        "Không thể hủy Job Card khi đơn đặt hãng backorder đang vận chuyển.");
            }
            throw new BusinessException(HttpStatus.CONFLICT, "BACKORDER_CANCEL_BLOCKED",
                    "Không thể hủy Job Card do đơn backorder ở trạng thái " + status + ".");
        }
    }

    private void releaseAndCancelBackordersForJobCard(
            UUID jobCardId, List<PartsBackorderResponse> backorders, String cancelReason) {
        if (partsClient == null || backorders == null || backorders.isEmpty()) {
            return;
        }
        for (PartsBackorderResponse backorder : backorders) {
            if (backorder == null) {
                continue;
            }
            String status = backorder.orderStatus() == null
                    ? "" : backorder.orderStatus().trim().toUpperCase(java.util.Locale.ROOT);
            if ("CANCELLED".equals(status)) {
                continue;
            }
            if ("DRAFT".equals(status) || "ORDERED_FACTORY".equals(status)) {
                PartsBackorderCancelResponse cancelled = partsClient.cancelBackorder(
                        backorder.poId(), new PartsBackorderCancelRequest(cancelReason, null));
                if (cancelled != null && cancelled.orderStatus() != null
                        && !"CANCELLED".equalsIgnoreCase(cancelled.orderStatus())) {
                    throw new BusinessException(HttpStatus.CONFLICT, "BACKORDER_CANCEL_FAILED",
                            "Không thể hủy đơn đặt hàng backorder " + backorder.poNumber() + ".");
                }
                continue;
            }
            if ("RECEIVED".equals(status) || "PARTIALLY_RECEIVED".equals(status)) {
                releaseBackorderHoldsForBackorder(jobCardId, backorder, cancelReason);
                continue;
            }
            if ("IN_TRANSIT".equals(status)) {
                throw new BusinessException(HttpStatus.CONFLICT, "BACKORDER_IN_TRANSIT",
                        "Không thể hủy Job Card khi đơn đặt hãng backorder đang vận chuyển.");
            }
            throw new BusinessException(HttpStatus.CONFLICT, "BACKORDER_CANCEL_BLOCKED",
                    "Không thể hủy Job Card do đơn backorder ở trạng thái " + status + ".");
        }
    }

    private void releaseBackorderHoldsForBackorder(
            UUID jobCardId, PartsBackorderResponse backorder, String cancelReason) {
        List<UUID> partIds = backorder.items() == null ? List.of() : backorder.items().stream()
                .filter(java.util.Objects::nonNull)
                .map(PartsBackorderItemResponse::partId)
                .filter(java.util.Objects::nonNull)
                .distinct()
                .toList();
        if (partIds.isEmpty()) {
            UUID requestId = UUID.nameUUIDFromBytes(
                    ("jc-cancel-hold:" + jobCardId + ":" + backorder.poId())
                            .getBytes(java.nio.charset.StandardCharsets.UTF_8));
            partsClient.releaseBackorderHolds(jobCardId, new PartsBackorderHoldReleaseRequest(
                    requestId, null, null, null, "JOB_CARD_CANCELLED", cancelReason));
            return;
        }
        for (UUID partId : partIds) {
            UUID requestId = UUID.nameUUIDFromBytes(
                    ("jc-cancel-hold:" + jobCardId + ":" + backorder.poId() + ":" + partId)
                            .getBytes(java.nio.charset.StandardCharsets.UTF_8));
            partsClient.releaseBackorderHolds(jobCardId, new PartsBackorderHoldReleaseRequest(
                    requestId, null, partId, null, "JOB_CARD_CANCELLED", cancelReason));
        }
    }

    private boolean hasReservedPartItems(ServiceQuotation quotation) {
        String partsItems = quotation.getPartsItems();
        return partsItems != null && !partsItems.isBlank() && !"[]".equals(partsItems.trim());
    }

    @Transactional
    public JobCard handover(UUID id, String changedBy) {
        JobCard jobCard = jobCardRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND, "JOB_CARD_NOT_FOUND",
                        "Không tìm thấy phiếu sửa chữa."));
        if ("COMPLETED".equals(jobCard.getStatus())) {
            completeRecallCampaign(jobCard);
            completeWarrantyClaim(jobCard, changedBy);
            return jobCard;
        }
        if (!"PAYMENT_PENDING".equals(jobCard.getStatus())) {
            throw new BusinessException(HttpStatus.CONFLICT, "PAYMENT_NOT_CONFIRMED",
                    "Chỉ có thể bàn giao xe sau khi phiếu ở trạng thái chờ thanh toán.");
        }
        InvoiceDTO invoice = invoiceForHandover(jobCard);
        if (invoice.totalAmount() != null && invoice.totalAmount().signum() > 0) {
            if (financePaymentVerifier == null) {
                throw new BusinessException(HttpStatus.SERVICE_UNAVAILABLE,
                        "FINANCE_PAYMENT_VERIFICATION_UNAVAILABLE",
                        "Chưa kết nối Finance để xác nhận hóa đơn đã thanh toán.");
            }
            financePaymentVerifier.requirePaid(invoice.invoiceNumber(), jobCard.getId(), invoice.totalAmount());
        }
        jobCard.setStatus("COMPLETED");
        jobCard.setEndTime(LocalDateTime.now(VIETNAM_ZONE));
        JobCard saved = jobCardRepository.save(jobCard);
        completeRecallCampaign(saved);
        completeWarrantyClaim(saved, changedBy);
        recordStatus(saved, "COMPLETED", changedBy);
        return saved;
    }

    private InvoiceDTO invoiceForHandover(JobCard jobCard) {
        if (isPolicyOnly(jobCard)) {
            return policyInvoice(jobCard);
        }
        ServiceQuotation quotation = serviceQuotationRepository.findByJobCardId(jobCard.getId()).stream()
                .filter(ServiceQuotation::isCurrent)
                .filter(item -> Set.of("APPROVED", "PARTIALLY_APPROVED").contains(item.getStatus()))
                .max(Comparator.comparing(
                        ServiceQuotation::getCustomerApprovedAt,
                        Comparator.nullsFirst(Comparator.naturalOrder())))
                .orElse(null);
        if (quotation != null) {
            return createInvoiceDto(jobCard, quotation);
        }
        if (isPackageOnlyReady(jobCard.getId())) {
            return packageInvoice(jobCard);
        }
        throw new BusinessException(HttpStatus.CONFLICT, "INVOICE_NOT_FOUND",
                "Không tìm thấy hóa đơn đã duyệt để xác minh thanh toán.");
    }

    private void completeWarrantyClaim(JobCard jobCard, String changedBy) {
        if (jobCard.getWarrantyClaimId() == null) {
            return;
        }
        if (warrantyClaimRepository == null) {
            throw new IllegalStateException("Warranty claim dependency is not configured");
        }
        WarrantyClaim claim = warrantyClaimRepository.findByIdForUpdate(jobCard.getWarrantyClaimId())
                .orElseThrow(() -> new BusinessException(HttpStatus.CONFLICT, "WARRANTY_CLAIM_NOT_FOUND",
                        "Không tìm thấy hồ sơ bảo hành liên kết."));
        if (Set.of("COMPLETED", "PAID", "CLOSED").contains(
                claim.getStatus() == null ? "" : claim.getStatus().trim().toUpperCase(java.util.Locale.ROOT))) {
            return;
        }
        if (!"APPROVED".equalsIgnoreCase(claim.getStatus())) {
            throw new BusinessException(HttpStatus.CONFLICT, "WARRANTY_CLAIM_NOT_APPROVED",
                    "Chỉ có thể bàn giao khi hồ sơ bảo hành đã được duyệt.");
        }
        claim.setStatus("COMPLETED");
        claim.setStatusUpdatedBy(changedBy);
        claim.setStatusUpdatedAt(LocalDateTime.now(VIETNAM_ZONE));
        claim.setStatusReason("Hoàn tất cùng Job Card.");
        warrantyClaimRepository.save(claim);
    }

    @Transactional
    public InvoiceDTO checkout(UUID id) {
        return checkout(id, "system");
    }

    @Transactional
    public InvoiceDTO checkout(UUID id, String changedBy) {
        JobCard jobCard = jobCardRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND, "JOB_CARD_NOT_FOUND",
                        "Không tìm thấy phiếu sửa chữa."));
        if ("INSPECTION_COMPLETED".equals(jobCard.getStatus())) {
            return inspectionInvoice(jobCard);
        }
        if ("INSPECTION_ONLY".equals(jobCard.getResolution())) {
            if (!"INSPECTING".equals(jobCard.getStatus())) {
                throw new BusinessException(HttpStatus.CONFLICT, "JOB_CARD_INVALID_STATE",
                        "Chỉ có thể quyết toán phí kiểm tra khi Job Card đang INSPECTING.");
            }
            validateInspectionResult(jobCard);
            if (jobCard.getInspectionFeePayable() == null) {
                throw new BusinessException(HttpStatus.CONFLICT, "INSPECTION_FEE_REQUIRED",
                        "Job Card chưa có snapshot phí kiểm tra.");
            }
            boolean openRepairTask = jobTaskRepository.findByJobCardId(jobCard.getId()).stream()
                    .anyMatch(task -> !"DIAGNOSIS".equals(task.getTaskType())
                            && !Set.of("CANCELLED", "FINISHED").contains(task.getStatus())
                            && !"REJECTED".equals(task.getApprovalStatus()));
            if (openRepairTask) {
                throw new BusinessException(HttpStatus.CONFLICT, "INSPECTION_REPAIR_TASKS_EXIST",
                        "Không thể hoàn tất chỉ kiểm tra khi còn hạng mục sửa chữa đang mở.");
            }
            InvoiceDTO invoice = inspectionInvoice(jobCard);
            if (invoice.totalAmount() != null && invoice.totalAmount().signum() > 0) {
                if (financePaymentVerifier == null) {
                    throw new BusinessException(HttpStatus.SERVICE_UNAVAILABLE,
                            "FINANCE_PAYMENT_VERIFICATION_UNAVAILABLE",
                            "Chưa kết nối Finance để xác nhận hóa đơn phí kiểm tra đã thanh toán.");
                }
                financePaymentVerifier.requirePaid(
                        invoice.invoiceNumber(), jobCard.getId(), invoice.totalAmount());
            }
            jobCard.setInspectionFeeCollectedAt(LocalDateTime.now(VIETNAM_ZONE));
            jobCard.setStatus("INSPECTION_COMPLETED");
            jobCard.setEndTime(LocalDateTime.now(VIETNAM_ZONE));
            JobCard saved = jobCardRepository.save(jobCard);
            recordStatus(saved, "INSPECTION_COMPLETED", changedBy);
            return inspectionInvoice(saved);
        }
        if (hasPendingApprovals(id)) {
            throw new BusinessException(HttpStatus.CONFLICT, "TASK_APPROVAL_PENDING",
                    "Không thể quyết toán khi còn hạng mục chờ khách hàng duyệt.");
        }
        if (isPolicyOnly(jobCard)) {
            if (Set.of("PAYMENT_PENDING", "COMPLETED").contains(jobCard.getStatus())) {
                return policyInvoice(jobCard);
            }
            if (!"QC_PASSED".equals(jobCard.getStatus())) {
                throw new BusinessException(HttpStatus.CONFLICT, "QC_NOT_PASSED",
                        "Job Card theo chính sách phải đạt QC trước khi xuất hóa đơn 0đ.");
            }
            jobCard.setStatus("PAYMENT_PENDING");
            JobCard saved = jobCardRepository.save(jobCard);
            recordStatus(saved, "PAYMENT_PENDING", changedBy);
            return policyInvoice(saved);
        }
        ServiceQuotation approvedQuotation = serviceQuotationRepository
                .findByJobCardId(id).stream()
                .filter(ServiceQuotation::isCurrent)
                .filter(quotation -> Set.of("APPROVED", "PARTIALLY_APPROVED").contains(quotation.getStatus()))
                .max(Comparator.comparing(
                        ServiceQuotation::getCustomerApprovedAt,
                        Comparator.nullsFirst(Comparator.naturalOrder())))
                .orElse(null);
        boolean approvedPackageWithoutQuote = approvedQuotation == null && isPackageOnlyReady(id);
        if (approvedQuotation == null && !approvedPackageWithoutQuote) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "QUOTATION_NOT_APPROVED",
                    "Cần có báo giá được khách hàng duyệt trước khi thanh toán.");
        }

        if ("PAYMENT_PENDING".equals(jobCard.getStatus()) || "COMPLETED".equals(jobCard.getStatus())) {
            return approvedPackageWithoutQuote
                    ? packageInvoice(jobCard)
                    : createInvoiceDto(jobCard, approvedQuotation);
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
        return approvedPackageWithoutQuote
                ? packageInvoice(saved)
                : createInvoiceDto(saved, approvedQuotation);
    }

    @Transactional(readOnly = true)
    public InvoiceDTO getInvoice(UUID id) {
        JobCard jobCard = jobCardRepository.findById(id)
                .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND, "JOB_CARD_NOT_FOUND",
                        "Không tìm thấy phiếu sửa chữa."));
        if (!Set.of("PAYMENT_PENDING", "COMPLETED", "INSPECTION_COMPLETED").contains(jobCard.getStatus())) {
            throw new BusinessException(HttpStatus.NOT_FOUND, "INVOICE_NOT_FOUND",
                    "Chưa có hóa đơn được checkout cho phiếu sửa chữa này.");
        }
        if ("INSPECTION_COMPLETED".equals(jobCard.getStatus())) {
            return inspectionInvoice(jobCard);
        }
        return invoiceForHandover(jobCard);
    }

    private InvoiceDTO packageInvoice(JobCard jobCard) {
        java.math.BigDecimal laborCost = jobTaskRepository.findByJobCardId(jobCard.getId()).stream()
                .filter(task -> "CUSTOMER".equals(task.getBillingParty()))
                .filter(task -> !"DIAGNOSIS".equals(task.getTaskType()))
                .filter(task -> Set.of("APPROVED", "NOT_REQUIRED").contains(task.getApprovalStatus()))
                .filter(task -> !"CANCELLED".equals(task.getStatus()))
                .map(task -> task.getStandardLaborHours().multiply(task.getHourlyRate()))
                .reduce(java.math.BigDecimal.ZERO, java.math.BigDecimal::add)
                .setScale(2, java.math.RoundingMode.HALF_UP);
        java.math.BigDecimal partsCost = resolveMaintenancePackagePartsCost(jobCard, laborCost);
        java.math.BigDecimal subtotal = laborCost.add(partsCost)
                .setScale(2, java.math.RoundingMode.HALF_UP);
        java.math.BigDecimal tax = subtotal.multiply(new java.math.BigDecimal("0.10"))
                .setScale(2, java.math.RoundingMode.HALF_UP);
        return new InvoiceDTO("SRV-" + jobCard.getJobCardNumber(), jobCard.getId(), null,
                jobCard.getCustomerId(), subtotal, tax, subtotal.add(tax).setScale(2, java.math.RoundingMode.HALF_UP));
    }

    private java.math.BigDecimal resolveMaintenancePackagePartsCost(
            JobCard jobCard, java.math.BigDecimal laborCost) {
        MaintenancePackage maintenancePackage = resolveMaintenancePackageForJobCard(jobCard);
        if (maintenancePackage == null) {
            return java.math.BigDecimal.ZERO.setScale(2, java.math.RoundingMode.HALF_UP);
        }
        String modelCode = resolveVehicleModel(jobCard.getVin());
        if (modelCode != null && maintenancePackageModelPriceRepository != null
                && maintenancePackage.getId() != null) {
            java.math.BigDecimal modelPartsCost = maintenancePackageModelPriceRepository
                    .findByMaintenancePackageIdInAndModelCodeIgnoreCase(
                            List.of(maintenancePackage.getId()), modelCode)
                    .stream()
                    .findFirst()
                    .map(com.mekong.workshop.entity.MaintenancePackageModelPrice::getPartsCost)
                    .orElse(null);
            if (modelPartsCost != null && modelPartsCost.signum() >= 0) {
                return modelPartsCost.setScale(2, java.math.RoundingMode.HALF_UP);
            }
        }
        if (maintenancePackage.getEstimatedCost() != null
                && maintenancePackage.getEstimatedCost().compareTo(laborCost) > 0) {
            return maintenancePackage.getEstimatedCost().subtract(laborCost)
                    .setScale(2, java.math.RoundingMode.HALF_UP);
        }
        return java.math.BigDecimal.ZERO.setScale(2, java.math.RoundingMode.HALF_UP);
    }

    private MaintenancePackage resolveMaintenancePackageForJobCard(JobCard jobCard) {
        if (maintenancePackageRepository == null || jobCard == null) {
            return null;
        }
        if (jobCard.getReceptionId() != null && serviceRequestItemRepository != null) {
            List<ServiceRequestItem> items = serviceRequestItemRepository
                    .findByReceptionIdOrderByCreatedAtAscIdAsc(jobCard.getReceptionId());
            for (ServiceRequestItem item : items) {
                if (item == null || !"MAINTENANCE_PACKAGE".equalsIgnoreCase(item.getItemType())
                        || "CANCELLED".equalsIgnoreCase(item.getApprovalStatus())
                        || "REJECTED".equalsIgnoreCase(item.getApprovalStatus())) {
                    continue;
                }
                if (item.getItemCode() != null && !item.getItemCode().isBlank()) {
                    MaintenancePackage found = maintenancePackageRepository
                            .findByCodeIgnoreCaseAndActiveTrue(item.getItemCode().trim())
                            .orElse(null);
                    if (found != null) {
                        return found;
                    }
                }
            }
        }
        if (jobCard.getAppointmentId() != null && appointmentRepository != null) {
            Appointment appointment = appointmentRepository.findById(jobCard.getAppointmentId()).orElse(null);
            if (appointment != null && appointment.getMileageMilestone() != null) {
                List<MaintenancePackage> packages = maintenancePackageRepository
                        .findByActiveTrueAndMileageMilestone(appointment.getMileageMilestone());
                if (!packages.isEmpty()) {
                    return packages.get(0);
                }
            }
        }
        return null;
    }

    private InvoiceDTO policyInvoice(JobCard jobCard) {
        java.math.BigDecimal zero = java.math.BigDecimal.ZERO.setScale(2, java.math.RoundingMode.HALF_UP);
        return new InvoiceDTO("SRV-" + jobCard.getJobCardNumber(), jobCard.getId(), null,
                jobCard.getCustomerId(), zero, zero, zero);
    }

    private boolean isPolicyOnly(JobCard jobCard) {
        List<JobTask> tasks = jobTaskRepository == null || jobCard == null || jobCard.getId() == null
                ? List.of() : jobTaskRepository.findByJobCardId(jobCard.getId());
        return JobCardQuotationPolicy.isPolicyOnly(jobCard, tasks);
    }

    private boolean hasApprovedQuotation(UUID jobCardId) {
        if (serviceQuotationRepository == null || jobCardId == null) {
            return false;
        }
        if (JobCardQuotationPolicy.hasApprovedQuotation(
                serviceQuotationRepository.findByJobCardId(jobCardId))) {
            return true;
        }
        return JobCardQuotationPolicy.hasApprovedQuotation(
                serviceQuotationRepository.findByJobCardIdAndStatus(jobCardId, "APPROVED"));
    }

    private void requireApprovedQuotationIfNeeded(JobCard jobCard, String message) {
        List<JobTask> tasks = jobTaskRepository == null || jobCard == null || jobCard.getId() == null
                ? List.of() : jobTaskRepository.findByJobCardId(jobCard.getId());
        requireApprovedQuotationIfNeeded(jobCard, tasks, message);
    }

    private void requireApprovedQuotationIfNeeded(JobCard jobCard, List<JobTask> tasks, String message) {
        if (jobCard == null) {
            return;
        }
        if (JobCardQuotationPolicy.requiresApprovedQuotation(jobCard, tasks)
                && !hasApprovedQuotation(jobCard.getId())) {
            throw new BusinessException(HttpStatus.CONFLICT, "QUOTATION_NOT_APPROVED", message);
        }
    }

    private boolean isWarrantyClaimApproved(JobCard jobCard) {
        return jobCard.getWarrantyClaimId() != null && warrantyClaimRepository != null
                && warrantyClaimRepository.findById(jobCard.getWarrantyClaimId())
                        .map(claim -> claim.getStatus() != null && Set.of("APPROVED", "COMPLETED", "PAID", "CLOSED")
                                .contains(claim.getStatus().trim().toUpperCase(java.util.Locale.ROOT)))
                        .orElse(false);
    }

    private void completeRecallCampaign(JobCard jobCard) {
        if (jobCard.getRecallCampaignVinId() == null) {
            return;
        }
        if (recallCampaignVinRepository == null) {
            throw new IllegalStateException("Recall campaign VIN dependency is not configured");
        }
        RecallCampaignVin campaignVin = recallCampaignVinRepository
                .findByIdForUpdate(jobCard.getRecallCampaignVinId())
                .orElseThrow(() -> new BusinessException(HttpStatus.CONFLICT, "RECALL_VIN_NOT_FOUND",
                        "Không tìm thấy VIN của chiến dịch đã liên kết với Job Card."));
        if (!jobCard.getVin().equalsIgnoreCase(campaignVin.getVin())
                || !java.util.Objects.equals(jobCard.getRecallCampaignId(), campaignVin.getCampaignId())) {
            throw new BusinessException(HttpStatus.CONFLICT, "RECALL_CAMPAIGN_VIN_MISMATCH",
                    "Liên kết chiến dịch triệu hồi không khớp Job Card.");
        }
        if (!"COMPLETED".equals(campaignVin.getCompletionStatus())
                || !campaignVin.isResolved() || campaignVin.getCompletedAt() == null
                || !jobCard.getJobCardNumber().equals(campaignVin.getJobCardNumber())) {
            campaignVin.setCompletionStatus("COMPLETED");
            campaignVin.setResolved(true);
            campaignVin.setCompletedAt(OffsetDateTime.now(VIETNAM_ZONE));
            campaignVin.setJobCardNumber(jobCard.getJobCardNumber());
            recallCampaignVinRepository.save(campaignVin);
        }
    }

    private InvoiceDTO inspectionInvoice(JobCard jobCard) {
        java.math.BigDecimal fee = (jobCard.getInspectionFeePayable() == null
                ? java.math.BigDecimal.ZERO : jobCard.getInspectionFeePayable())
                .setScale(2, java.math.RoundingMode.HALF_UP);
        java.math.BigDecimal rate = inspectionTaxRate == null
                ? new java.math.BigDecimal("0.10") : inspectionTaxRate;
        java.math.BigDecimal tax = fee.multiply(rate)
                .setScale(2, java.math.RoundingMode.HALF_UP);
        java.math.BigDecimal total = fee.add(tax)
                .setScale(2, java.math.RoundingMode.HALF_UP);
        return new InvoiceDTO("SRV-" + jobCard.getJobCardNumber(), jobCard.getId(), null,
                jobCard.getCustomerId(), fee, tax, total);
    }

    private boolean isPackageOnlyReady(UUID jobCardId) {
        JobCard card = jobCardRepository.findById(jobCardId).orElse(null);
        List<JobTask> tasks = jobTaskRepository == null
                ? List.of() : jobTaskRepository.findByJobCardId(jobCardId);
        return JobCardQuotationPolicy.isPackageOnlyReady(card, tasks);
    }

    private boolean hasPendingApprovals(UUID jobCardId) {
        return jobTaskRepository.findByJobCardId(jobCardId).stream()
                .anyMatch(task -> !"CANCELLED".equals(task.getStatus())
                        && "CUSTOMER".equals(task.getBillingParty())
                        && "PENDING_APPROVAL".equals(task.getApprovalStatus()));
    }

    private boolean hasInspectionResult(UUID jobCardId) {
        List<JobTask> diagnosisTasks = jobTaskRepository.findByJobCardId(jobCardId).stream()
                .filter(task -> "DIAGNOSIS".equals(task.getTaskType()))
                .filter(task -> !"CANCELLED".equals(task.getStatus()))
                .toList();
        if (diagnosisTasks.isEmpty()) {
            throw new BusinessException(HttpStatus.CONFLICT, "INSPECTION_DIAGNOSIS_TASKS_EMPTY",
                    "Không còn task chẩn đoán đang hoạt động.");
        }
        return diagnosisTasks.stream().allMatch(task ->
                "FINISHED".equals(task.getStatus()) && task.getNotes() != null && !task.getNotes().isBlank());
    }

    private boolean hasAcceptedCompleteInspectionReport(UUID jobCardId) {
        if (inspectionReportItemRepository == null) {
            return false;
        }
        com.mekong.workshop.entity.InspectionReport report = findAcceptedInspectionReport(jobCardId);
        return report != null && inspectionReportItemRepository
                .findByInspectionReportIdOrderBySystemGroupCodeAscItemNameAsc(report.getId()).stream()
                .noneMatch(item -> "NOT_CHECKED".equals(item.getStatus()));
    }

    private com.mekong.workshop.entity.InspectionReport findAcceptedInspectionReport(UUID jobCardId) {
        return inspectionReportRepository == null ? null : inspectionReportRepository
                .findFirstByJobCardIdOrderByCreatedAtDesc(jobCardId)
                .filter(candidate -> "ACCEPTED".equals(candidate.getStatus()))
                .orElse(null);
    }

    private void validateInspectionResult(UUID jobCardId) {
        if (!hasInspectionResult(jobCardId)) {
            throw new BusinessException(HttpStatus.CONFLICT, "INSPECTION_RESULT_REQUIRED",
                    "Cần hoàn tất và ghi kết quả các task chẩn đoán trước khi quyết toán phí kiểm tra.");
        }
    }

    private void validateInspectionResult(JobCard jobCard) {
        if (jobCard.getInspectionPackageCode() != null) {
            com.mekong.workshop.entity.InspectionReport report =
                    findAcceptedInspectionReport(jobCard.getId());
            if (report == null) {
                throw new BusinessException(HttpStatus.CONFLICT, "INSPECTION_REPORT_NOT_ACCEPTED",
                        "Cần có báo cáo kiểm tra được Quản đốc nghiệm thu trước khi tiếp tục.");
            }
            if (inspectionReportItemRepository == null
                    || inspectionReportItemRepository
                            .findByInspectionReportIdOrderBySystemGroupCodeAscItemNameAsc(report.getId())
                            .stream().anyMatch(item -> "NOT_CHECKED".equals(item.getStatus()))) {
                throw new BusinessException(HttpStatus.CONFLICT, "INSPECTION_REPORT_INCOMPLETE",
                        "Báo cáo kiểm tra còn hạng mục chưa kiểm tra.");
            }
            return;
        }
        validateInspectionResult(jobCard.getId());
    }

    private void validateInspectionCompletion(JobCard jobCard) {
        if (!"INSPECTION_ONLY".equals(jobCard.getResolution())
                || jobCard.getInspectionFeeCollectedAt() == null) {
            throw new BusinessException(HttpStatus.CONFLICT, "INSPECTION_FEE_NOT_COLLECTED",
                    "Chỉ hoàn tất kiểm tra khi resolution là INSPECTION_ONLY và phí đã được thu.");
        }
        validateInspectionResult(jobCard);
        boolean openRepairTask = jobTaskRepository.findByJobCardId(jobCard.getId()).stream()
                .anyMatch(task -> !"DIAGNOSIS".equals(task.getTaskType())
                        && !Set.of("CANCELLED", "FINISHED").contains(task.getStatus())
                        && !"REJECTED".equals(task.getApprovalStatus()));
        if (openRepairTask) {
            throw new BusinessException(HttpStatus.CONFLICT, "INSPECTION_REPAIR_TASKS_EXIST",
                    "Còn hạng mục sửa chữa đang mở.");
        }
    }

    private InvoiceDTO createInvoiceDto(JobCard jobCard, ServiceQuotation quotation) {
        return new InvoiceDTO(
                "SRV-" + jobCard.getJobCardNumber(),
                jobCard.getId(),
                quotation.getId(),
                jobCard.getCustomerId(),
                quotation.getTotalLaborCost().add(quotation.getTotalPartsCost())
                        .add(quotation.getTotalInspectionFee()),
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
        java.util.Map<String, List<String>> allowed = java.util.Map.ofEntries(
                java.util.Map.entry("INTAKE", List.of("INSPECTING", "QUOTED", "WAITING_PARTS")),
                java.util.Map.entry("INSPECTING", List.of("QUOTED", "INSPECTION_COMPLETED")),
                java.util.Map.entry("QUOTED", List.of("CUSTOMER_APPROVED", "INSPECTING")),
                java.util.Map.entry("CUSTOMER_APPROVED", List.of("IN_PROGRESS", "WAITING_PARTS")),
                java.util.Map.entry("IN_PROGRESS", List.of("WAITING_PARTS", "QC_PENDING")),
                java.util.Map.entry("WAITING_PARTS", List.of("CUSTOMER_APPROVED", "IN_PROGRESS", "CANCELLED")),
                java.util.Map.entry("QC_PENDING", List.of("QC_PASSED")),
                java.util.Map.entry("QC_PASSED", List.of("PAYMENT_PENDING")),
                java.util.Map.entry("PAYMENT_PENDING", List.of("COMPLETED")),
                java.util.Map.entry("COMPLETED", List.of("CLOSED")));
        if (!allowed.getOrDefault(current, List.of()).contains(next) && !current.equals(next)) {
            throw new BusinessException(HttpStatus.CONFLICT, "JOB_CARD_INVALID_STATE",
                    "Không thể chuyển trạng thái phiếu sửa chữa theo luồng yêu cầu.");
        }
    }

    private String validateVin(String vin) {
        if (vin == null || vin.isBlank()) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "VIN_REQUIRED", "Vui lòng cung cấp số VIN.");
        }
        String normalizedVin = vin.trim().toUpperCase(java.util.Locale.ROOT);
        if (!normalizedVin.matches("[A-HJ-NPR-Z0-9]{17}")) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "INVALID_VIN_FORMAT",
                    "VIN phải gồm đúng 17 ký tự hợp lệ.");
        }
        if (!customerVehicleRepository.existsById(normalizedVin)) {
            throw new BusinessException(HttpStatus.NOT_FOUND, "VEHICLE_NOT_FOUND",
                    "Không tìm thấy xe trong dữ liệu xưởng.");
        }
        return normalizedVin;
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
