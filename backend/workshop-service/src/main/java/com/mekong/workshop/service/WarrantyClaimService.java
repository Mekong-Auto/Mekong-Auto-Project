package com.mekong.workshop.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.dto.OemWarrantyClaimRequest;
import com.mekong.workshop.dto.OemWarrantyClaimResponse;
import com.mekong.workshop.dto.OemWarrantyPayoutResponse;
import com.mekong.workshop.dto.PartsCatalogItemDTO;
import com.mekong.workshop.dto.PartsJobCardItemResponse;
import com.mekong.workshop.dto.QuotationPart;
import com.mekong.workshop.dto.WarrantyClaimFromJobCardRequest;
import com.mekong.workshop.dto.WarrantyClaimOemSubmissionRequest;
import com.mekong.workshop.dto.WarrantyClaimResponseDTO;
import com.mekong.workshop.dto.WarrantyPolicyResponseDTO;
import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.entity.RecallCampaignEntity;
import com.mekong.workshop.entity.ServiceOperation;
import com.mekong.workshop.entity.ServiceQuotation;
import com.mekong.workshop.entity.WarrantyClaim;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.RecallCampaignRepository;
import com.mekong.workshop.repository.ServiceOperationRepository;
import com.mekong.workshop.repository.ServiceQuotationRepository;
import com.mekong.workshop.repository.WarrantyClaimRepository;
import com.mekong.workshop.util.WorkshopPersonnelIdentity;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.DateTimeException;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
public class WarrantyClaimService {

    private static final ZoneId VIETNAM_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final BigDecimal DEFAULT_OEM_LABOR_RATE = new BigDecimal("350000.00");

    private final WarrantyClaimRepository warrantyClaimRepository;
    private final CustomerVehicleRepository customerVehicleRepository;
    private final WarrantyPolicySummaryService warrantyPolicySummaryService;
    private RestClient workshopOemRestClient;
    private JobCardRepository jobCardRepository;
    private JobTaskRepository jobTaskRepository;
    private ServiceQuotationRepository serviceQuotationRepository;
    private ServiceOperationRepository serviceOperationRepository;
    private RecallCampaignRepository recallCampaignRepository;
    private PartsClient partsClient;
    private com.mekong.workshop.repository.JobCardChangeLogRepository changeLogRepository;
    private ObjectMapper objectMapper = new ObjectMapper();

    public WarrantyClaimService(WarrantyClaimRepository warrantyClaimRepository,
                                CustomerVehicleRepository customerVehicleRepository,
                                WarrantyPolicySummaryService warrantyPolicySummaryService) {
        this.warrantyClaimRepository = warrantyClaimRepository;
        this.customerVehicleRepository = customerVehicleRepository;
        this.warrantyPolicySummaryService = warrantyPolicySummaryService;
    }

    @Autowired
    public void setWorkshopOemRestClient(@Qualifier("workshopOemRestClient") RestClient workshopOemRestClient) {
        this.workshopOemRestClient = workshopOemRestClient;
    }

    @Autowired(required = false)
    public void setJobCardClaimDependencies(
            JobCardRepository jobCardRepository,
            JobTaskRepository jobTaskRepository,
            ServiceQuotationRepository serviceQuotationRepository,
            ServiceOperationRepository serviceOperationRepository,
            RecallCampaignRepository recallCampaignRepository,
            PartsClient partsClient,
            ObjectMapper objectMapper) {
        this.jobCardRepository = jobCardRepository;
        this.jobTaskRepository = jobTaskRepository;
        this.serviceQuotationRepository = serviceQuotationRepository;
        this.serviceOperationRepository = serviceOperationRepository;
        this.recallCampaignRepository = recallCampaignRepository;
        this.partsClient = partsClient;
        if (objectMapper != null) {
            this.objectMapper = objectMapper;
        }
    }

    @Autowired(required = false)
    public void setChangeLogRepository(
            com.mekong.workshop.repository.JobCardChangeLogRepository changeLogRepository) {
        this.changeLogRepository = changeLogRepository;
    }

    /**
     * {@code JobCard.warrantyOverride} is transient, so after a reload the flag is lost. The override
     * decision made at job card creation is persisted as a WARRANTY_POLICY_OVERRIDE change log entry.
     */
    private boolean isWarrantyOverridden(JobCard jobCard) {
        if (Boolean.TRUE.equals(jobCard.getWarrantyOverride())) {
            return true;
        }
        return changeLogRepository != null && jobCard.getId() != null
                && changeLogRepository.existsByJobCardIdAndActionType(
                        jobCard.getId(), "WARRANTY_POLICY_OVERRIDE");
    }

    public WarrantyClaim create(WarrantyClaim claim) {
        return create(claim, null);
    }

    public WarrantyClaim create(WarrantyClaim claim, UUID customerId) {
        claim.setId(null);
        claim.setJobCardId(null);
        claim.setStatusUpdatedBy(null);
        claim.setStatusUpdatedAt(null);
        claim.setStatusReason(null);
        claim.setOemRef(null);
        claim.setApprovedAmount(null);
        claim.setPaidAt(null);
        claim.setOemSubmittedAt(null);
        String claimType = normalizeClaimType(claim.getClaimType());
        if (customerId != null && "RECALL".equals(claimType)) {
            throw new BusinessException(HttpStatus.FORBIDDEN, "RECALL_CLAIM_STAFF_ONLY",
                    "Hồ sơ quyết toán triệu hồi do nhân viên xưởng lập.");
        }
        claim.setClaimType(claimType);
        if (claim.getVin() == null
                || !claim.getVin().trim().toUpperCase(Locale.ROOT).matches("[A-HJ-NPR-Z0-9]{17}")) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "INVALID_VIN_FORMAT",
                    "VIN phải gồm đúng 17 ký tự hợp lệ.");
        }
        claim.setVin(claim.getVin().trim().toUpperCase(Locale.ROOT));
        CustomerVehicle vehicle = customerVehicleRepository.findById(claim.getVin())
                .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND, "VEHICLE_NOT_FOUND",
                        "Không tìm thấy xe trong dữ liệu xưởng."));
        if (customerId != null && !customerId.equals(vehicle.getCustomerId())) {
            throw new BusinessException(HttpStatus.NOT_FOUND, "VEHICLE_NOT_FOUND",
                    "Không tìm thấy xe này trong tài khoản của bạn.");
        }
        if ("WARRANTY".equals(claimType)) {
            validateWarranty(vehicle, claim);
        } else if (claim.getEvidenceImages() == null || claim.getEvidenceImages().isBlank()) {
            claim.setEvidenceImages("[]");
        }
        claim.setStatus("SUBMITTED");
        if (customerId != null) {
            claim.setClaimDate(LocalDateTime.now(VIETNAM_ZONE));
        }
        if (claim.getClaimDate() == null) {
            claim.setClaimDate(LocalDateTime.now(VIETNAM_ZONE));
        }
        return warrantyClaimRepository.save(claim);
    }

    @Transactional
    public WarrantyClaim createFromJobCard(
            UUID jobCardId, WarrantyClaimFromJobCardRequest request, Authentication authentication) {
        if (jobCardRepository == null || jobTaskRepository == null) {
            throw new IllegalStateException("Job card claim dependencies are not configured");
        }
        JobCard jobCard = jobCardRepository.findByIdForUpdate(jobCardId)
                .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND, "JOB_CARD_NOT_FOUND",
                        "Không tìm thấy phiếu sửa chữa."));
        if (!Set.of("QC_PASSED", "PAYMENT_PENDING", "COMPLETED", "CLOSED").contains(jobCard.getStatus())) {
            throw conflict("JOB_CARD_NOT_READY_FOR_CLAIM",
                    "Chỉ lập hồ sơ claim sau khi phiếu sửa chữa đã đạt QC hoặc hoàn tất.");
        }
        CustomerVehicle vehicle = customerVehicleRepository.findById(jobCard.getVin())
                .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND, "VEHICLE_NOT_FOUND",
                        "Không tìm thấy xe trong dữ liệu xưởng."));
        List<JobTask> allTasks = jobTaskRepository.findByJobCardId(jobCardId);
        String claimType = resolveClaimTypeForJobCard(jobCard, allTasks, request);

        warrantyClaimRepository.findFirstByJobCardIdAndClaimTypeIgnoreCaseOrderByIdDesc(jobCardId, claimType)
                .filter(existing -> !Set.of("REJECTED", "CANCELLED")
                        .contains(existing.getStatus() == null ? "" : existing.getStatus().toUpperCase(Locale.ROOT)))
                .ifPresent(existing -> {
                    throw conflict("WARRANTY_CLAIM_ALREADY_EXISTS",
                            "Phiếu sửa chữa này đã có hồ sơ claim " + claimType + " đang hoạt động.");
                });

        List<JobTask> policyTasks = allTasks.stream()
                .filter(task -> !"CANCELLED".equalsIgnoreCase(task.getStatus()))
                .filter(task -> matchesClaimPolicy(claimType, task))
                .toList();

        WarrantyClaim claim = new WarrantyClaim();
        claim.setVin(jobCard.getVin());
        claim.setCustomerName(vehicle.getCustomerName());
        claim.setJobCardId(jobCard.getId());
        claim.setClaimType(claimType);
        claim.setEvidenceImages(request != null && request.evidenceImages() != null
                && !request.evidenceImages().isBlank() ? request.evidenceImages().trim() : "[]");

        if ("RECALL".equals(claimType)) {
            if (jobCard.getRecallCampaignId() == null && policyTasks.isEmpty()) {
                throw new BusinessException(HttpStatus.UNPROCESSABLE_ENTITY, "RECALL_CLAIM_NOT_APPLICABLE",
                        "Phiếu sửa chữa không có hạng mục hoặc chiến dịch triệu hồi để lập Recall Claim.");
            }
        } else {
            boolean hasWarrantyContext = "WARRANTY_CLAIM".equalsIgnoreCase(jobCard.getServiceType())
                    || "WARRANTY_ONLY".equalsIgnoreCase(jobCard.getBillingMode())
                    || !policyTasks.isEmpty();
            if (!hasWarrantyContext) {
                throw new BusinessException(HttpStatus.UNPROCESSABLE_ENTITY, "WARRANTY_CLAIM_NOT_APPLICABLE",
                        "Phiếu sửa chữa không có hạng mục bảo hành để lập Warranty Claim.");
            }
            if (!isWarrantyOverridden(jobCard)) {
                validateWarranty(vehicle, claim);
            }
        }

        BigDecimal overrideRate = request == null ? null : request.oemLaborRate();
        if (overrideRate != null && overrideRate.signum() < 0) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "INVALID_OEM_LABOR_RATE",
                    "Đơn giá giờ công OEM không được âm.");
        }

        BigDecimal laborAmount = calculatePolicyLaborAmount(policyTasks, overrideRate);
        BigDecimal partsAmount = calculatePolicyPartsAmount(jobCard, claimType, policyTasks);
        BigDecimal claimedAmount = laborAmount.add(partsAmount).setScale(2, RoundingMode.HALF_UP);

        claim.setLaborAmount(laborAmount);
        claim.setPartsAmount(partsAmount);
        claim.setClaimedAmount(claimedAmount);
        claim.setIssueDescription(resolveClaimDescription(jobCard, claimType, request));
        claim.setStatus("SUBMITTED");
        LocalDateTime now = LocalDateTime.now(VIETNAM_ZONE);
        claim.setClaimDate(now);
        claim.setStatusUpdatedBy(WorkshopPersonnelIdentity.loginIdentity(authentication));
        claim.setStatusUpdatedAt(now);

        WarrantyClaim saved = warrantyClaimRepository.save(claim);
        if ("WARRANTY".equals(claimType) && jobCard.getWarrantyClaimId() == null) {
            jobCard.setWarrantyClaimId(saved.getId());
            jobCardRepository.save(jobCard);
        }
        return saved;
    }

    private void validateWarranty(CustomerVehicle vehicle, WarrantyClaim claim) {
        WarrantyPolicyResponseDTO evaluation = warrantyPolicySummaryService.forVehicle(vehicle);
        if (evaluation == null || !evaluation.eligible()) {
            String reason = evaluation == null ? "WARRANTY_NOT_CONFIGURED" : evaluation.reason();
            switch (reason) {
                case "CURRENT_MILEAGE_UNAVAILABLE" -> throw new BusinessException(
                        HttpStatus.UNPROCESSABLE_ENTITY, "CURRENT_MILEAGE_REQUIRED",
                        "Cần có số km hiện tại để xác nhận điều kiện bảo hành.");
                case "WARRANTY_KM_EXCEEDED" -> throw new BusinessException(
                        HttpStatus.UNPROCESSABLE_ENTITY, "WARRANTY_KM_EXCEEDED",
                        "Số km hiện tại đã vượt quá giới hạn bảo hành.");
                default -> throw new BusinessException(HttpStatus.UNPROCESSABLE_ENTITY, "WARRANTY_EXPIRED",
                        "Thời hạn bảo hành của xe đã hết.");
            }
        }
        if (claim.getEvidenceImages() == null || claim.getEvidenceImages().isBlank()) {
            claim.setEvidenceImages("[]");
        }
    }

    public List<WarrantyClaim> getAll() {
        return warrantyClaimRepository.findAll();
    }

    public List<WarrantyClaim> getByVin(String vin) {
        return warrantyClaimRepository.findByVin(vin);
    }

    public List<WarrantyClaim> getVisibleClaims(String vin, UUID customerId) {
        if (customerId == null) {
            return vin == null || vin.isBlank()
                    ? warrantyClaimRepository.findAll()
                    : warrantyClaimRepository.findByVin(vin.trim().toUpperCase(java.util.Locale.ROOT));
        }
        if (vin != null && !vin.isBlank()) {
            String normalizedVin = vin.trim().toUpperCase(java.util.Locale.ROOT);
            CustomerVehicle vehicle = customerVehicleRepository.findById(normalizedVin)
                    .filter(candidate -> customerId.equals(candidate.getCustomerId()))
                    .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND, "VEHICLE_NOT_FOUND",
                            "Không tìm thấy xe này trong tài khoản của bạn."));
            return warrantyClaimRepository.findByVin(vehicle.getVin());
        }
        List<String> ownedVins = customerVehicleRepository.findByCustomerId(customerId).stream()
                .map(CustomerVehicle::getVin)
                .toList();
        return ownedVins.isEmpty() ? List.of() : warrantyClaimRepository.findByVinIn(ownedVins);
    }

    public List<WarrantyClaimResponseDTO> getVisibleClaimResponses(String vin, UUID customerId) {
        List<WarrantyClaim> claims = getVisibleClaims(vin, customerId);
        if (claims.isEmpty()) {
            return List.of();
        }
        Map<String, CustomerVehicle> vehiclesByVin = customerVehicleRepository.findByVinIn(
                        claims.stream().map(WarrantyClaim::getVin).distinct().toList())
                .stream().collect(java.util.stream.Collectors.toMap(CustomerVehicle::getVin, vehicle -> vehicle));
        return claims.stream().map(claim -> {
            CustomerVehicle vehicle = vehiclesByVin.get(claim.getVin());
            String vehicleModel = vehicle == null ? null : vehicle.getBrand() + " " + vehicle.getModel();
            return new WarrantyClaimResponseDTO(
                    claim.getId(),
                    claim.getVin(),
                    claim.getCustomerName() != null ? claim.getCustomerName()
                            : vehicle == null ? null : vehicle.getCustomerName(),
                    claim.getIssueDescription(),
                    claim.getStatus(),
                    claim.getClaimDate(),
                    claim.getEvidenceImages(),
                    claim.getOemRef(),
                    claim.getApprovedAmount(),
                    claim.getPaidAt(),
                    claim.getJobCardId(),
                    vehicle == null ? null : vehicle.getCustomerPhone(),
                    vehicle == null ? null : vehicle.getLicensePlate(),
                    vehicleModel,
                    vehicle == null ? null : vehicle.getDeliveredAt(),
                    claim.getStatusUpdatedBy(), claim.getStatusUpdatedAt(), claim.getStatusReason(),
                    claim.getClaimType() == null ? "WARRANTY" : claim.getClaimType(),
                    claim.getLaborAmount(), claim.getPartsAmount(), claim.getClaimedAmount());
        }).toList();
    }

    @Transactional
    public WarrantyClaim updateStatus(Long id, String requestedStatus, String reason,
                                      Authentication authentication) {
        String next = normalizeStatus(requestedStatus);
        if (!hasAnyRole(authentication, Set.of(
                "SERVICE_ADVISOR", "WARRANTY_SPECIALIST", "SERVICE_MANAGER", "ADMIN",
                "SYSTEM_ADMIN", "GENERAL_MANAGER", "MANAGER", "GM"))) {
            throw new BusinessException(HttpStatus.FORBIDDEN, "WARRANTY_CLAIM_STATUS_FORBIDDEN",
                    "Không có quyền cập nhật trạng thái hồ sơ bảo hành.");
        }
        if (Set.of("APPROVED", "REJECTED").contains(next)
                && !hasAnyRole(authentication, Set.of(
                        "WARRANTY_SPECIALIST", "SERVICE_MANAGER", "ADMIN",
                        "SYSTEM_ADMIN", "GENERAL_MANAGER", "MANAGER", "GM"))) {
            throw new BusinessException(HttpStatus.FORBIDDEN, "WARRANTY_CLAIM_DECISION_FORBIDDEN",
                    "Chỉ chuyên viên bảo hành hoặc quản lý được duyệt/từ chối hồ sơ.");
        }
        String normalizedReason = reason == null || reason.isBlank() ? null : reason.trim();
        if ("REJECTED".equals(next) && normalizedReason == null) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "WARRANTY_CLAIM_REJECTION_REASON_REQUIRED",
                    "Cần ghi lý do từ chối hồ sơ bảo hành.");
        }
        WarrantyClaim claim = warrantyClaimRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND, "WARRANTY_CLAIM_NOT_FOUND",
                        "Không tìm thấy hồ sơ bảo hành."));
        String current = normalizeStatus(claim.getStatus());
        if (!validTransition(current, next)) {
            throw new BusinessException(HttpStatus.CONFLICT, "WARRANTY_CLAIM_INVALID_TRANSITION",
                    "Không thể chuyển hồ sơ bảo hành từ " + current + " sang " + next + ".");
        }
        if (("PAID".equals(next) || ("PAID".equals(current) && "CLOSED".equals(next))
                || ("COMPLETED".equals(current) && Set.of("PAID", "CLOSED").contains(next)))
                && !hasAnyRole(authentication, Set.of(
                        "WARRANTY_SPECIALIST", "SERVICE_MANAGER", "ADMIN",
                        "SYSTEM_ADMIN", "GENERAL_MANAGER", "MANAGER", "GM"))) {
            throw new BusinessException(HttpStatus.FORBIDDEN, "WARRANTY_CLAIM_DECISION_FORBIDDEN",
                    "Chỉ chuyên viên bảo hành hoặc quản lý được cập nhật quyết toán hồ sơ.");
        }
        claim.setStatus(next);
        claim.setStatusUpdatedBy(WorkshopPersonnelIdentity.loginIdentity(authentication));
        claim.setStatusUpdatedAt(LocalDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh")));
        claim.setStatusReason(normalizedReason);
        if ("PAID".equals(next) && claim.getPaidAt() == null) {
            claim.setPaidAt(OffsetDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh")));
        }
        return warrantyClaimRepository.save(claim);
    }

    @Transactional
    public WarrantyClaim submitToOem(
            Long id, WarrantyClaimOemSubmissionRequest request, Authentication authentication) {
        WarrantyClaim claim = lockClaim(id);
        if (claim.getOemRef() != null) {
            throw conflict("WARRANTY_CLAIM_ALREADY_SUBMITTED_TO_OEM",
                    "Hồ sơ bảo hành đã được gửi hãng.");
        }
        if (!Set.of("SUBMITTED", "OPEN", "PENDING_APPROVAL").contains(normalizeStatus(claim.getStatus()))) {
            throw conflict("WARRANTY_CLAIM_INVALID_TRANSITION",
                    "Hồ sơ bảo hành chưa ở trạng thái có thể gửi hãng.");
        }
        if (workshopOemRestClient == null) {
            throw oemUnavailable("OEM warranty client is not configured", null);
        }
        BigDecimal effectiveClaimedAmount = (request != null && request.claimedAmount() != null)
                ? request.claimedAmount()
                : claim.getClaimedAmount();
        OemWarrantyClaimRequest oemRequest = new OemWarrantyClaimRequest(
                claim.getVin(), claim.getIssueDescription(),
                effectiveClaimedAmount,
                request == null ? null : request.notes());
        OemWarrantyClaimResponse response;
        try {
            response = workshopOemRestClient.post()
                    .uri("/api/v1/oem/warranty-claims")
                    .body(oemRequest)
                    .retrieve()
                    .body(OemWarrantyClaimResponse.class);
        } catch (RestClientException exception) {
            throw oemUnavailable("OEM warranty submission failed", exception);
        }
        if (response == null || response.claimId() == null || response.claimId().isBlank()
                || response.claimId().trim().length() > 120
                || response.status() == null
                || !Set.of("APPROVED", "REJECTED", "PENDING_APPROVAL")
                        .contains(response.status().trim().toUpperCase(java.util.Locale.ROOT))
                || (response.approvedAmount() != null && response.approvedAmount().signum() < 0)) {
            throw oemUnavailable("OEM returned an invalid warranty claim response", null);
        }
        claim.setOemRef(response.claimId().trim());
        if (effectiveClaimedAmount != null && claim.getClaimedAmount() == null) {
            claim.setClaimedAmount(effectiveClaimedAmount.setScale(2, RoundingMode.HALF_UP));
        }
        claim.setApprovedAmount(response.approvedAmount());
        claim.setOemSubmittedAt(OffsetDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh")));
        claim.setStatus(response.status().trim().toUpperCase(java.util.Locale.ROOT));
        claim.setStatusUpdatedBy(WorkshopPersonnelIdentity.loginIdentity(authentication));
        claim.setStatusUpdatedAt(LocalDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh")));
        claim.setStatusReason(response.message() == null ? null : truncate(response.message(), 1000));
        return warrantyClaimRepository.save(claim);
    }

    @Transactional
    public WarrantyClaim payoutFromOem(Long id, Authentication authentication) {
        WarrantyClaim claim = lockClaim(id);
        if (!Set.of("APPROVED", "COMPLETED").contains(normalizeStatus(claim.getStatus()))) {
            throw conflict("WARRANTY_CLAIM_INVALID_TRANSITION",
                    "Chỉ hồ sơ đã được hãng phê duyệt hoặc đã hoàn tất sửa chữa mới được yêu cầu chi trả.");
        }
        if (claim.getOemRef() == null || claim.getOemRef().isBlank()) {
            throw conflict("WARRANTY_CLAIM_NOT_SUBMITTED_TO_OEM",
                    "Hồ sơ chưa có mã tham chiếu từ hãng.");
        }
        if (workshopOemRestClient == null) {
            throw oemUnavailable("OEM warranty client is not configured", null);
        }
        OemWarrantyPayoutResponse response;
        try {
            response = workshopOemRestClient.post()
                    .uri("/api/v1/oem/warranty-claims/{claimId}/payout", claim.getOemRef())
                    .retrieve()
                    .body(OemWarrantyPayoutResponse.class);
        } catch (RestClientException exception) {
            throw oemUnavailable("OEM warranty payout failed", exception);
        }
        if (response == null || !"PAID".equals(response.status())
                || !claim.getOemRef().equals(response.claimId())
                || response.payoutRef() == null || response.payoutRef().isBlank()
                || response.paidAt() == null) {
            throw oemUnavailable("OEM returned an invalid warranty payout response", null);
        }
        OffsetDateTime paidAt;
        try {
            paidAt = OffsetDateTime.parse(response.paidAt());
        } catch (DateTimeException exception) {
            throw oemUnavailable("OEM returned an invalid payout timestamp", exception);
        }
        claim.setStatus("PAID");
        claim.setPaidAt(paidAt);
        claim.setStatusUpdatedBy(WorkshopPersonnelIdentity.loginIdentity(authentication));
        claim.setStatusUpdatedAt(LocalDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh")));
        claim.setStatusReason(truncate(
                "Payout " + response.payoutRef().trim()
                        + (response.message() == null || response.message().isBlank()
                                ? "" : ": " + response.message().trim()),
                1000));
        return warrantyClaimRepository.save(claim);
    }

    private WarrantyClaim lockClaim(Long id) {
        return warrantyClaimRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND, "WARRANTY_CLAIM_NOT_FOUND",
                        "Không tìm thấy hồ sơ bảo hành."));
    }

    private BusinessException conflict(String code, String message) {
        return new BusinessException(HttpStatus.CONFLICT, code, message);
    }

    private BusinessException oemUnavailable(String message, Throwable cause) {
        return new BusinessException(HttpStatus.BAD_GATEWAY, "OEM_WARRANTY_UNAVAILABLE", message, cause);
    }

    private String truncate(String value, int maxLength) {
        return value.length() <= maxLength ? value : value.substring(0, maxLength);
    }

    private String normalizeStatus(String status) {
        String normalized = status == null ? "" : status.trim().toUpperCase(java.util.Locale.ROOT);
        if (!Set.of("SUBMITTED", "OPEN", "PENDING_APPROVAL", "APPROVED", "PAID",
                "REJECTED", "COMPLETED", "CLOSED", "CANCELLED").contains(normalized)) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "WARRANTY_CLAIM_STATUS_INVALID",
                    "Trạng thái hồ sơ bảo hành không hợp lệ.");
        }
        return normalized;
    }

    private boolean validTransition(String current, String next) {
        return switch (current) {
            case "SUBMITTED" -> Set.of("OPEN", "PENDING_APPROVAL", "APPROVED", "REJECTED").contains(next);
            case "OPEN" -> Set.of("PENDING_APPROVAL", "APPROVED", "REJECTED").contains(next);
            case "PENDING_APPROVAL" -> Set.of("APPROVED", "REJECTED").contains(next);
            case "APPROVED" -> Set.of("COMPLETED", "PAID").contains(next);
            case "COMPLETED" -> Set.of("PAID", "CLOSED").contains(next);
            case "PAID" -> "CLOSED".equals(next);
            default -> false;
        };
    }

    private String normalizeClaimType(String claimType) {
        if (claimType == null || claimType.isBlank()) {
            return "WARRANTY";
        }
        String normalized = claimType.trim().toUpperCase(Locale.ROOT);
        if ("WARRANTY_CLAIM".equals(normalized)) {
            return "WARRANTY";
        }
        if ("RECALL_SERVICE".equals(normalized) || "RECALL_CLAIM".equals(normalized)) {
            return "RECALL";
        }
        if (!Set.of("WARRANTY", "RECALL").contains(normalized)) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "INVALID_CLAIM_TYPE",
                    "Loại hồ sơ claim không hợp lệ (chỉ hỗ trợ WARRANTY hoặc RECALL).");
        }
        return normalized;
    }

    private String resolveClaimTypeForJobCard(
            JobCard jobCard, List<JobTask> tasks, WarrantyClaimFromJobCardRequest request) {
        if (request != null && request.claimType() != null && !request.claimType().isBlank()) {
            return normalizeClaimType(request.claimType());
        }
        boolean isRecall = jobCard.getRecallCampaignId() != null
                || "RECALL_SERVICE".equalsIgnoreCase(jobCard.getServiceType())
                || "RECALL_ONLY".equalsIgnoreCase(jobCard.getBillingMode())
                || tasks.stream().anyMatch(task -> !"CANCELLED".equalsIgnoreCase(task.getStatus())
                        && ("RECALL".equalsIgnoreCase(task.getBillingParty())
                        || "RECALL".equalsIgnoreCase(task.getTaskType())));
        return isRecall ? "RECALL" : "WARRANTY";
    }

    private boolean matchesClaimPolicy(String claimType, JobTask task) {
        if ("RECALL".equals(claimType)) {
            return "RECALL".equalsIgnoreCase(task.getBillingParty())
                    || "RECALL".equalsIgnoreCase(task.getTaskType());
        }
        return "WARRANTY".equalsIgnoreCase(task.getBillingParty());
    }

    private BigDecimal calculatePolicyLaborAmount(List<JobTask> policyTasks, BigDecimal overrideRate) {
        BigDecimal total = BigDecimal.ZERO;
        for (JobTask task : policyTasks) {
            BigDecimal hours = task.getStandardLaborHours() == null
                    ? BigDecimal.ZERO : task.getStandardLaborHours();
            if (hours.signum() <= 0) {
                continue;
            }
            BigDecimal rate = resolveOemLaborRate(task, overrideRate);
            total = total.add(hours.multiply(rate));
        }
        return total.setScale(2, RoundingMode.HALF_UP);
    }

    private BigDecimal resolveOemLaborRate(JobTask task, BigDecimal overrideRate) {
        if (overrideRate != null) {
            return overrideRate.setScale(2, RoundingMode.HALF_UP);
        }
        if (task.getHourlyRate() != null && task.getHourlyRate().signum() > 0) {
            return task.getHourlyRate().setScale(2, RoundingMode.HALF_UP);
        }
        if (serviceOperationRepository != null && task.getOperationCode() != null
                && !task.getOperationCode().isBlank()) {
            ServiceOperation op = serviceOperationRepository
                    .findByOperationCodeIgnoreCase(task.getOperationCode().trim())
                    .orElse(null);
            if (op != null && op.getDefaultHourlyRate() != null && op.getDefaultHourlyRate().signum() > 0) {
                return op.getDefaultHourlyRate().setScale(2, RoundingMode.HALF_UP);
            }
        }
        return DEFAULT_OEM_LABOR_RATE;
    }

    private BigDecimal calculatePolicyPartsAmount(
            JobCard jobCard, String claimType, List<JobTask> policyTasks) {
        Set<UUID> policyTaskIds = policyTasks.stream()
                .map(JobTask::getId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());

        BigDecimal quotationPartsTotal = calculatePolicyPartsFromQuotations(jobCard.getId(), policyTaskIds);
        if (quotationPartsTotal.signum() > 0) {
            return quotationPartsTotal;
        }

        if (partsClient != null) {
            BigDecimal issuedOrRequestedTotal = calculatePolicyPartsFromPartsService(
                    jobCard, claimType, policyTaskIds);
            if (issuedOrRequestedTotal.signum() > 0) {
                return issuedOrRequestedTotal;
            }
            if ("RECALL".equals(claimType) && jobCard.getRecallCampaignId() != null
                    && recallCampaignRepository != null) {
                RecallCampaignEntity campaign = recallCampaignRepository
                        .findById(jobCard.getRecallCampaignId()).orElse(null);
                if (campaign != null && campaign.getRequiredPartCode() != null
                        && !campaign.getRequiredPartCode().isBlank()) {
                    try {
                        PartsCatalogItemDTO item = partsClient.getPartCatalogItem(
                                campaign.getRequiredPartCode().trim());
                        if (item != null && item.retailPrice() != null && item.retailPrice().signum() > 0) {
                            return item.retailPrice().setScale(2, RoundingMode.HALF_UP);
                        }
                    } catch (ResponseStatusException exception) {
                        if (exception.getStatusCode().value() != HttpStatus.NOT_FOUND.value()) {
                            throw mapPolicyPartsError(exception);
                        }
                    }
                }
            }
        }
        return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
    }

    private BigDecimal calculatePolicyPartsFromQuotations(UUID jobCardId, Set<UUID> policyTaskIds) {
        if (serviceQuotationRepository == null || policyTaskIds.isEmpty()) {
            return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        }
        ServiceQuotation latest = serviceQuotationRepository.findByJobCardId(jobCardId).stream()
                .filter(q -> q != null && !Set.of("REJECTED", "CANCELLED").contains(
                        q.getStatus() == null ? "" : q.getStatus().trim().toUpperCase(Locale.ROOT)))
                .max(Comparator.comparing(ServiceQuotation::getQuotationVersion,
                        Comparator.nullsFirst(Comparator.naturalOrder())))
                .orElse(null);
        if (latest == null || latest.getPartsItems() == null || latest.getPartsItems().isBlank()) {
            return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        }
        try {
            List<QuotationPart> parts = objectMapper.readValue(latest.getPartsItems(),
                    objectMapper.getTypeFactory().constructCollectionType(List.class, QuotationPart.class));
            return parts.stream()
                    .filter(part -> part != null && part.getTaskId() != null
                            && policyTaskIds.contains(part.getTaskId())
                            && part.getQuantity() != null && part.getQuantity() > 0
                            && part.getUnitPrice() != null && part.getUnitPrice().signum() >= 0)
                    .map(part -> part.getUnitPrice().multiply(BigDecimal.valueOf(part.getQuantity())))
                    .reduce(BigDecimal.ZERO, BigDecimal::add)
                    .setScale(2, RoundingMode.HALF_UP);
        } catch (Exception ignored) {
            return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        }
    }

    private BigDecimal calculatePolicyPartsFromPartsService(
            JobCard jobCard, String claimType, Set<UUID> policyTaskIds) {
        UUID jobCardId = jobCard.getId();
        UUID policyQuotationId = UUID.nameUUIDFromBytes(("policy-parts:" + jobCardId)
                .getBytes(java.nio.charset.StandardCharsets.UTF_8));
        List<PartsJobCardItemResponse> items;
        boolean usedScopedLookup = false;
        try {
            List<PartsJobCardItemResponse> scoped = partsClient.getJobCardParts(jobCardId, policyQuotationId, 1);
            if (scoped != null && !scoped.isEmpty()) {
                items = scoped;
                usedScopedLookup = true;
            } else {
                items = partsClient.getJobCardParts(jobCardId);
            }
        } catch (ResponseStatusException exception) {
            throw mapPolicyPartsError(exception);
        }
        if (items == null || items.isEmpty()) {
            return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        }

        String recallRequiredPart = null;
        if (jobCard.getRecallCampaignId() != null && recallCampaignRepository != null) {
            RecallCampaignEntity campaign = recallCampaignRepository
                    .findById(jobCard.getRecallCampaignId()).orElse(null);
            if (campaign != null && campaign.getRequiredPartCode() != null
                    && !campaign.getRequiredPartCode().isBlank()) {
                recallRequiredPart = campaign.getRequiredPartCode().trim().toUpperCase(Locale.ROOT);
            }
        }

        java.util.Map<String, Integer> remainingExcludedBySku = usedScopedLookup
                ? java.util.Map.of()
                : new java.util.LinkedHashMap<>(nonPolicyQuotationPartQuantities(jobCardId, policyTaskIds));

        BigDecimal total = BigDecimal.ZERO;
        for (PartsJobCardItemResponse item : items) {
            if (item == null || item.partNumber() == null || item.partNumber().isBlank()) {
                continue;
            }
            String status = item.status() == null ? "" : item.status().trim().toUpperCase(Locale.ROOT);
            if (Set.of("RETURNED", "RELEASED", "CANCELLED").contains(status)) {
                continue;
            }
            int qty = (item.quantityIssued() != null && item.quantityIssued() > 0)
                    ? item.quantityIssued()
                    : (item.quantityRequested() == null ? 0 : item.quantityRequested());
            if (qty <= 0) {
                continue;
            }
            String normalizedSku = item.partNumber().trim().toUpperCase(Locale.ROOT);
            if ("RECALL".equals(claimType)) {
                if (recallRequiredPart != null && !recallRequiredPart.equals(normalizedSku)) {
                    continue;
                }
            } else if (recallRequiredPart != null && recallRequiredPart.equals(normalizedSku)) {
                continue;
            }
            if (!usedScopedLookup) {
                int excludedQty = remainingExcludedBySku.getOrDefault(normalizedSku, 0);
                if (excludedQty > 0) {
                    int deducted = Math.min(excludedQty, qty);
                    remainingExcludedBySku.put(normalizedSku, excludedQty - deducted);
                    qty -= deducted;
                    if (qty <= 0) {
                        continue;
                    }
                }
            }
            try {
                PartsCatalogItemDTO catalog = partsClient.getPartCatalogItem(item.partNumber().trim());
                if (catalog != null && catalog.retailPrice() != null && catalog.retailPrice().signum() > 0) {
                    total = total.add(catalog.retailPrice().multiply(BigDecimal.valueOf(qty)));
                }
            } catch (ResponseStatusException exception) {
                if (exception.getStatusCode().value() != HttpStatus.NOT_FOUND.value()) {
                    throw mapPolicyPartsError(exception);
                }
            }
        }
        return total.setScale(2, RoundingMode.HALF_UP);
    }

    private java.util.Map<String, Integer> nonPolicyQuotationPartQuantities(
            UUID jobCardId, Set<UUID> policyTaskIds) {
        if (serviceQuotationRepository == null) {
            return java.util.Map.of();
        }
        ServiceQuotation latest = serviceQuotationRepository.findByJobCardId(jobCardId).stream()
                .filter(q -> q != null && !Set.of("REJECTED", "CANCELLED").contains(
                        q.getStatus() == null ? "" : q.getStatus().trim().toUpperCase(Locale.ROOT)))
                .max(Comparator.comparing(ServiceQuotation::getQuotationVersion,
                        Comparator.nullsFirst(Comparator.naturalOrder())))
                .orElse(null);
        if (latest == null || latest.getPartsItems() == null || latest.getPartsItems().isBlank()) {
            return java.util.Map.of();
        }
        try {
            List<QuotationPart> parts = objectMapper.readValue(latest.getPartsItems(),
                    objectMapper.getTypeFactory().constructCollectionType(List.class, QuotationPart.class));
            java.util.Map<String, Integer> excluded = new java.util.LinkedHashMap<>();
            for (QuotationPart part : parts) {
                if (part == null || part.getPartNumber() == null || part.getPartNumber().isBlank()
                        || part.getQuantity() == null || part.getQuantity() <= 0) {
                    continue;
                }
                if (part.getTaskId() == null || !policyTaskIds.contains(part.getTaskId())) {
                    excluded.merge(part.getPartNumber().trim().toUpperCase(Locale.ROOT),
                            part.getQuantity(), Integer::sum);
                }
            }
            return excluded;
        } catch (Exception ignored) {
            return java.util.Map.of();
        }
    }

    private RuntimeException mapPolicyPartsError(ResponseStatusException exception) {
        if (exception instanceof BusinessException) {
            return exception;
        }
        HttpStatus status = HttpStatus.resolve(exception.getStatusCode().value());
        if (status == HttpStatus.FORBIDDEN) {
            return new BusinessException(HttpStatus.FORBIDDEN, "PARTS_ACCESS_DENIED",
                    "Không đủ quyền truy vấn phụ tùng từ Parts service để lập hồ sơ claim.", exception);
        }
        if (status == HttpStatus.UNAUTHORIZED) {
            return new BusinessException(HttpStatus.UNAUTHORIZED, "PARTS_UNAUTHORIZED",
                    "Thiếu xác thực khi truy vấn phụ tùng từ Parts service.", exception);
        }
        if (status == HttpStatus.SERVICE_UNAVAILABLE) {
            return new BusinessException(HttpStatus.SERVICE_UNAVAILABLE, "PARTS_UNAVAILABLE",
                    "Parts service đang tạm gián đoạn, không thể tổng hợp tiền phụ tùng cho claim.", exception);
        }
        return new BusinessException(HttpStatus.BAD_GATEWAY, "PARTS_VERIFICATION_FAILED",
                "Không thể xác minh tiền phụ tùng từ Parts service để lập hồ sơ claim.", exception);
    }

    private String resolveClaimDescription(
            JobCard jobCard, String claimType, WarrantyClaimFromJobCardRequest request) {
        if (request != null && request.issueDescription() != null && !request.issueDescription().isBlank()) {
            return request.issueDescription().trim();
        }
        if ("RECALL".equals(claimType) && jobCard.getRecallCampaignId() != null && recallCampaignRepository != null) {
            RecallCampaignEntity campaign = recallCampaignRepository
                    .findById(jobCard.getRecallCampaignId()).orElse(null);
            if (campaign != null && campaign.getTitle() != null && !campaign.getTitle().isBlank()) {
                return "Triệu hồi " + campaign.getCampaignCode() + ": " + campaign.getTitle().trim();
            }
        }
        if (jobCard.getInitialSymptoms() != null && !jobCard.getInitialSymptoms().isBlank()) {
            return jobCard.getInitialSymptoms().trim();
        }
        return "RECALL".equals(claimType)
                ? "Hồ sơ thanh toán triệu hồi cho phiếu " + jobCard.getJobCardNumber()
                : "Hồ sơ bảo hành cho phiếu " + jobCard.getJobCardNumber();
    }

    private boolean hasAnyRole(Authentication authentication, Set<String> allowedRoles) {
        if (authentication == null) {
            return false;
        }
        return authentication.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .map(value -> value.startsWith("ROLE_") ? value.substring(5) : value)
                .anyMatch(allowedRoles::contains);
    }
}
