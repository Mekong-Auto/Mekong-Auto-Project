package com.mekong.workshop.service;

import com.mekong.workshop.util.WorkshopPersonnelIdentity;
import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.entity.ServiceQuotation;
import com.mekong.workshop.dto.GenerateQuotationRequest;
import com.mekong.workshop.dto.QuotationPart;
import com.mekong.workshop.dto.PartsCatalogItemDTO;
import com.mekong.workshop.dto.PartsReservationItemDTO;
import com.mekong.workshop.dto.PartsReservationRequest;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.ServiceQuotationRepository;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.JobCardStatusHistoryRepository;
import com.mekong.workshop.repository.WorkshopPersonnelRepository;
import com.mekong.workshop.config.WorkshopCustomerIdentity;
import com.mekong.workshop.entity.JobCardStatusHistory;
import com.mekong.workshop.dto.ServiceQuotationSummaryDTO;
import org.springframework.stereotype.Service;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.jwt.Jwt;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.Comparator;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.exception.InvalidRequestException;
import com.mekong.workshop.util.QuotationLineEligibility;

@Service
public class ServiceQuotationService {
    private static final ZoneId VIETNAM_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private final ServiceQuotationRepository quotationRepository;
    private final JobTaskRepository jobTaskRepository;
    private final JobCardRepository jobCardRepository;
    private final ObjectMapper objectMapper;
    private final PartsClient partsClient;
    private final JobCardStatusHistoryRepository statusHistoryRepository;
    private final WorkshopPersonnelRepository personnelRepository;
    private final IdentityCustomerClient identityCustomerClient;
    private com.mekong.workshop.repository.InspectionReportRepository inspectionReportRepository;
    private com.mekong.workshop.repository.InspectionReportItemRepository inspectionReportItemRepository;

    public ServiceQuotationService(ServiceQuotationRepository quotationRepository,
                                   JobTaskRepository jobTaskRepository,
                                   JobCardRepository jobCardRepository,
                                   ObjectMapper objectMapper,
                                   PartsClient partsClient,
                                   JobCardStatusHistoryRepository statusHistoryRepository,
                                   WorkshopPersonnelRepository personnelRepository,
                                   IdentityCustomerClient identityCustomerClient) {
        this.quotationRepository = quotationRepository;
        this.jobTaskRepository = jobTaskRepository;
        this.jobCardRepository = jobCardRepository;
        this.objectMapper = objectMapper;
        this.partsClient = partsClient;
        this.statusHistoryRepository = statusHistoryRepository;
        this.personnelRepository = personnelRepository;
        this.identityCustomerClient = identityCustomerClient;
    }

    @org.springframework.beans.factory.annotation.Autowired
    public void setInspectionReportRepositories(
            com.mekong.workshop.repository.InspectionReportRepository reports,
            com.mekong.workshop.repository.InspectionReportItemRepository items) {
        this.inspectionReportRepository = reports;
        this.inspectionReportItemRepository = items;
    }


    @Transactional
    public ServiceQuotation generate(UUID jobCardId, BigDecimal partsCost, BigDecimal taxRate) {
        validateQuotationInputs(partsCost, taxRate);
        BigDecimal safePartsCost = partsCost == null ? BigDecimal.ZERO : partsCost;
        BigDecimal safeTaxRate = (taxRate == null ? BigDecimal.ZERO : taxRate)
                .setScale(2, RoundingMode.HALF_UP);
        com.mekong.workshop.entity.JobCard jobCard = lockJobCardForQuotation(jobCardId);
        List<JobTask> tasks = jobTaskRepository.findByJobCardId(jobCardId);
        BigDecimal laborCost = tasks.stream()
                .filter(QuotationLineEligibility::isQuotableTask)
                .map(task -> (task.getStandardLaborHours() == null ? BigDecimal.ZERO : task.getStandardLaborHours())
                        .multiply(task.getHourlyRate() == null ? BigDecimal.ZERO : task.getHourlyRate()))
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);
        BigDecimal inspectionFee = jobCard.getInspectionFeePayable() == null
                ? BigDecimal.ZERO : jobCard.getInspectionFeePayable().setScale(2, RoundingMode.HALF_UP);

        BigDecimal taxableSubtotal = laborCost.add(safePartsCost).add(inspectionFee);
        BigDecimal taxAmount = taxableSubtotal.multiply(safeTaxRate)
                .setScale(2, RoundingMode.HALF_UP);
        BigDecimal grandTotal = taxableSubtotal.add(taxAmount)
                .setScale(2, RoundingMode.HALF_UP);

        List<ServiceQuotation> previous = quotationRepository.findByJobCardId(jobCardId);
        ServiceQuotation legacyApproved = latestApprovedQuotation(jobCardId);
        if (previous.isEmpty() && legacyApproved != null) {
            legacyApproved.setQuotationVersion((legacyApproved.getQuotationVersion() == null ? 1
                    : legacyApproved.getQuotationVersion()) + 1);
            legacyApproved.setStatus("DRAFT");
            legacyApproved.setCurrent(true);
            legacyApproved.setCustomerApprovedAt(null);
            legacyApproved.setApprovedBy(null);
            legacyApproved.setApprovalChannel(null);
            legacyApproved.setApprovedAt(null);
            legacyApproved.setRejectionReason(null);
            if (legacyApproved.getTaxRate() == null) {
                legacyApproved.setTaxRate(safeTaxRate);
            }
            legacyApproved.setUpdatedAt(LocalDateTime.now(VIETNAM_ZONE));
            return quotationRepository.save(legacyApproved);
        }
        previous.forEach(existing -> existing.setCurrent(false));
        if (!previous.isEmpty()) {
            quotationRepository.saveAllAndFlush(previous);
        }
        ServiceQuotation quotation = new ServiceQuotation();
        int nextVersion = previous.stream()
                .map(ServiceQuotation::getQuotationVersion)
                .filter(java.util.Objects::nonNull)
                .max(Integer::compareTo).orElse(0) + 1;
        quotation.setQuotationVersion(nextVersion);
        quotation.setCurrent(true);
        quotation.setCreatedAt(LocalDateTime.now(VIETNAM_ZONE));
        quotation.setJobCardId(jobCardId);
        quotation.setTotalLaborCost(laborCost);
        quotation.setTotalPartsCost(safePartsCost.setScale(2, RoundingMode.HALF_UP));
        quotation.setTotalInspectionFee(inspectionFee);
        quotation.setTaxRate(safeTaxRate);
        quotation.setTaxAmount(taxAmount);
        quotation.setGrandTotal(grandTotal);
        quotation.setPartsItems("[]");
        quotation.setStatus("DRAFT");
        quotation.setUpdatedAt(LocalDateTime.now(VIETNAM_ZONE));
        return quotationRepository.save(quotation);
    }

    public void validateQuotationInputs(BigDecimal partsCost, BigDecimal taxRate) {
        if (partsCost != null && partsCost.signum() < 0) {
            throw new InvalidRequestException(
                    "QUOTATION_PARTS_COST_INVALID", "Tổng tiền phụ tùng không được âm.");
        }
        if (taxRate != null && (taxRate.signum() < 0 || taxRate.compareTo(BigDecimal.ONE) > 0)) {
            throw new InvalidRequestException(
                    "QUOTATION_TAX_RATE_INVALID", "Thuế suất phải nằm trong khoảng từ 0 đến 1.");
        }
    }

    public List<ServiceQuotation> getByJobCard(UUID jobCardId, UUID customerId) {
        validateCustomerOwnership(jobCardId, customerId);
        List<ServiceQuotation> quotations = quotationRepository.findByJobCardId(jobCardId);
        if (customerId == null) {
            return quotations;
        }
        return quotations.stream()
                .filter(quotation -> !"DRAFT".equals(quotation.getStatus()))
                .toList();
    }

    public List<ServiceQuotation> getForSettlement(UUID jobCardId) {
        if (jobCardRepository.findById(jobCardId).filter(row -> "PAYMENT_PENDING".equals(row.getStatus())).isEmpty()) {
            throw new BusinessException(HttpStatus.NOT_FOUND, "JOB_CARD_NOT_FOUND", "Không tìm thấy phiếu chờ quyết toán.");
        }
        return quotationRepository.findByJobCardId(jobCardId).stream()
                .filter(ServiceQuotation::isCurrent)
                .filter(quotation -> Set.of("APPROVED", "PARTIALLY_APPROVED").contains(quotation.getStatus()))
                .toList();
    }

    public ServiceQuotation getById(UUID quotationId, UUID customerId) {
        ServiceQuotation quotation = quotationRepository.findById(quotationId)
                .orElseThrow(this::quotationNotFound);
        validateCustomerOwnership(quotation.getJobCardId(), customerId);
        if (customerId != null && "DRAFT".equals(quotation.getStatus())) {
            throw quotationNotFound();
        }
        return quotation;
    }

    public List<ServiceQuotationSummaryDTO> listForStaff(
            String status, UUID jobCardId, String vin,
            LocalDateTime fromTime, LocalDateTime toTime, Authentication authentication) {
        Set<String> staffRoles = Set.of("ROLE_SERVICE_ADVISOR", "ROLE_FOREMAN_QC");
        boolean authorized = authentication != null && authentication.isAuthenticated()
                && authentication.getAuthorities().stream()
                .anyMatch(authority -> staffRoles.contains(authority.getAuthority()));
        if (!authorized) {
            throw new BusinessException(HttpStatus.FORBIDDEN, "QUOTATION_LIST_FORBIDDEN",
                    "Chỉ Cố vấn dịch vụ hoặc Quản đốc được xem danh sách báo giá.");
        }
        if (fromTime != null && toTime != null && fromTime.isAfter(toTime)) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "INVALID_DATE_RANGE",
                    "Thời gian bắt đầu không được sau thời gian kết thúc.");
        }

        String normalizedStatus = status == null || status.isBlank()
                ? null : status.trim().toUpperCase(java.util.Locale.ROOT);
        if (normalizedStatus != null && !Set.of(
                "DRAFT", "SENT_TO_CUSTOMER", "PARTIALLY_APPROVED", "APPROVED", "REJECTED")
                .contains(normalizedStatus)) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "INVALID_QUOTATION_STATUS",
                    "Trạng thái báo giá không hợp lệ.");
        }
        String normalizedVin = vin == null || vin.isBlank()
                ? "%" : "%" + vin.trim().toUpperCase(java.util.Locale.ROOT) + "%";
        return quotationRepository.findStaffSummaries(
                normalizedStatus != null, normalizedStatus == null ? "" : normalizedStatus,
                jobCardId != null, jobCardId,
                normalizedVin,
                fromTime != null, fromTime,
                toTime != null, toTime);
    }

    @org.springframework.transaction.annotation.Transactional
    public ServiceQuotation approveAsActor(
            UUID quotationId, Authentication authentication, String authorization) {
        if (authentication == null || !authentication.isAuthenticated()) {
            throw new BusinessException(HttpStatus.FORBIDDEN, "QUOTATION_APPROVAL_FORBIDDEN",
                    "Không xác định được người duyệt báo giá.");
        }
        UUID customerId = WorkshopCustomerIdentity.customerId(authentication);
        boolean serviceAdvisor = authentication.getAuthorities().stream()
                .anyMatch(authority -> "ROLE_SERVICE_ADVISOR".equals(authority.getAuthority()));
        if (customerId == null && !serviceAdvisor) {
            throw new BusinessException(HttpStatus.FORBIDDEN, "QUOTATION_APPROVAL_FORBIDDEN",
                    "Chỉ khách hàng hoặc Cố vấn dịch vụ được duyệt báo giá.");
        }
        UUID approverId = customerId == null ? resolveStaffApproverId(authentication) : customerId;
        return approve(quotationId, customerId, approverId, customerId == null ? "COUNTER" : "PORTAL",
                authorization);
    }

    private UUID resolveStaffApproverId(Authentication authentication) {
        if (authentication == null || !(authentication.getPrincipal() instanceof Jwt)) {
            try {
                return UUID.fromString(authentication.getName());
            } catch (IllegalArgumentException | NullPointerException exception) {
                // Non-JWT staff principals are resolved by their configured login name below.
            }
        }
        return WorkshopPersonnelIdentity.findActive(
                        authentication, "SERVICE_ADVISOR", personnelRepository)
                .map(com.mekong.workshop.entity.WorkshopPersonnel::getId)
                .orElseThrow(() -> new BusinessException(HttpStatus.FORBIDDEN,
                        "QUOTATION_APPROVER_ID_UNRESOLVED",
                        "Không thể liên kết tài khoản Cố vấn dịch vụ với mã nhân sự."));
    }

    private ServiceQuotation approve(
            UUID quotationId, UUID customerId, UUID approvedBy, String approvalChannel, String authorization) {
        ServiceQuotation quotation = quotationRepository.findById(quotationId)
                .orElseThrow(this::quotationNotFound);
        com.mekong.workshop.entity.JobCard jobCard = lockJobCardForQuotation(quotation.getJobCardId());
        quotation = quotationRepository.findByIdForUpdate(quotationId)
                .orElseThrow(this::quotationNotFound);
        validateCustomerOwnership(quotation.getJobCardId(), customerId);
        if (!List.of("DRAFT", "SENT_TO_CUSTOMER", "PARTIALLY_APPROVED").contains(quotation.getStatus())
                || ("DRAFT".equals(quotation.getStatus()) && customerId != null)) {
            throw new BusinessException(HttpStatus.CONFLICT, "QUOTATION_INVALID_STATE",
                    "Báo giá vừa thay đổi trạng thái. Vui lòng tải lại báo giá.");
        }
        assertCounterMayAct(quotation, customerId == null, authorization);
        List<QuotationPart> quotationParts = readParts(quotation);
        if (quotationParts.isEmpty() && quotation.getTotalPartsCost().signum() > 0) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "QUOTATION_PARTS_REQUIRED",
                    "Cần có danh sách phụ tùng chi tiết trước khi duyệt báo giá.");
        }
        LocalDateTime approvedAt = LocalDateTime.now(VIETNAM_ZONE);
        List<JobTask> tasks = jobTaskRepository.findByJobCardId(quotation.getJobCardId());
        for (JobTask task : tasks) {
            if ("CUSTOMER".equals(task.getBillingParty())
                    && "PENDING_APPROVAL".equals(task.getApprovalStatus())) {
                task.setApprovalStatus("APPROVED");
                task.setApprovalReason(null);
                task.setDecidedBy(approvedBy.toString());
                task.setDecidedAt(approvedAt);
                task.setDecisionSource("PORTAL".equals(approvalChannel)
                        ? "CUSTOMER_PORTAL" : "STAFF_ON_BEHALF");
            }
        }
        recalculateQuotationTotals(quotation, tasks);
        releaseSupersededQuotationsBeforeReserve(quotation);
        List<QuotationPart> reservableParts = QuotationLineEligibility.reservableParts(quotationParts, tasks);
        boolean reserved = false;
        int currentVersion = quotation.getQuotationVersion() == null ? 1 : quotation.getQuotationVersion();
        if (!reservableParts.isEmpty()) {
            int targetVersion = quotation.getPartsReservedAt() != null
                    ? currentVersion + 1
                    : currentVersion;
            List<PartsReservationItemDTO> items = reservableParts.stream()
                    .map(this::toReservationItem)
                    .toList();
            partsClient.reserveParts(quotation.getJobCardId(), new PartsReservationRequest(
                    quotation.getId(),
                    targetVersion,
                    items,
                    "Quotation approved"));
            quotation.setQuotationVersion(targetVersion);
            reserved = true;
        } else if (quotation.getPartsReservedAt() != null && partsClient != null) {
            partsClient.releaseParts(quotation.getJobCardId(), new com.mekong.workshop.dto.PartsReleaseRequest(
                    quotation.getId(),
                    currentVersion,
                    "QUOTATION_APPROVED_EMPTY_PARTS",
                    "Giải phóng giữ chỗ do báo giá duyệt không còn phụ tùng"));
        }
        quotation.setStatus("APPROVED");
        quotation.setCustomerApprovedAt(approvedAt);
        quotation.setApprovedBy(approvedBy);
        quotation.setApprovalChannel(approvalChannel);
        quotation.setApprovedAt(approvedAt);
        quotation.setPartsReservedAt(reserved ? approvedAt : null);
        quotation.setUpdatedAt(LocalDateTime.now(VIETNAM_ZONE));
        try {
            markAsCurrent(quotation);
            ServiceQuotation savedQuotation = quotationRepository.saveAndFlush(quotation);
            jobTaskRepository.saveAll(tasks);
            transitionJobCard(jobCard, "CUSTOMER_APPROVED",
                    customerId == null ? approvedBy.toString() : "CUSTOMER");
            return savedQuotation;
        } catch (RuntimeException exception) {
            if (reserved) {
                quotation.setPartsReservedAt(null);
                try {
                    partsClient.releaseParts(quotation.getJobCardId(), new com.mekong.workshop.dto.PartsReleaseRequest(
                            quotation.getId(), quotation.getQuotationVersion(), "APPROVAL_ROLLBACK",
                            "Rollback do lỗi lưu báo giá"));
                } catch (RuntimeException releaseException) {
                    org.slf4j.LoggerFactory.getLogger(ServiceQuotationService.class)
                            .error("Unable to compensate Parts reservation for quotation {}",
                                    quotation.getId(), releaseException);
                }
            }
            throw exception;
        }
    }

    private void releaseSupersededQuotationsBeforeReserve(ServiceQuotation targetQuotation) {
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
                        && !readParts(other).isEmpty())
                .toList();
        if (priorReserved.isEmpty()) {
            return;
        }
        List<com.mekong.workshop.dto.PartsJobCardItemResponse> existingJobCardParts =
                partsClient.getJobCardParts(targetQuotation.getJobCardId());
        boolean hasIssuedParts = existingJobCardParts != null && existingJobCardParts.stream()
                .anyMatch(item -> item != null && item.quantityIssued() != null && item.quantityIssued() > 0);
        if (hasIssuedParts) {
            throw new BusinessException(HttpStatus.CONFLICT, "PRIOR_QUOTATION_PARTS_ALREADY_ISSUED",
                    "Báo giá trước đó đã có phụ tùng xuất kho. Cần phối hợp kho phụ tùng xử lý trước khi giữ chỗ báo giá bổ sung.");
        }
        for (ServiceQuotation prior : priorReserved) {
            partsClient.releaseParts(targetQuotation.getJobCardId(),
                    new com.mekong.workshop.dto.PartsReleaseRequest(
                            prior.getId(),
                            prior.getQuotationVersion(),
                            "QUOTATION_SUPERSEDED",
                            "Giải phóng giữ chỗ báo giá cũ trước khi giữ chỗ báo giá mới"));
            prior.setPartsReservedAt(null);
            prior.setUpdatedAt(LocalDateTime.now(VIETNAM_ZONE));
        }
        quotationRepository.saveAll(priorReserved);
    }

    @Transactional
    public ServiceQuotation send(UUID quotationId) {
        ServiceQuotation quotation = quotationRepository.findById(quotationId)
                .orElseThrow(this::quotationNotFound);
        com.mekong.workshop.entity.JobCard jobCard = lockJobCardForQuotation(quotation.getJobCardId());
        quotation = quotationRepository.findByIdForUpdate(quotationId)
                .orElseThrow(this::quotationNotFound);
        if (!"DRAFT".equals(quotation.getStatus())) {
            throw new BusinessException(HttpStatus.CONFLICT, "QUOTATION_INVALID_STATE",
                    "Chỉ báo giá ở trạng thái DRAFT mới được gửi cho khách hàng.");
        }
        boolean requiresDiagnosis = "GENERAL_REPAIR".equals(jobCard.getServiceType())
                || jobCard.getInspectionPackageCode() != null;
        if ("INSPECTING".equals(jobCard.getStatus())
                || (requiresDiagnosis && "INTAKE".equals(jobCard.getStatus()))) {
            requireInspectionResults(jobCard.getId());
        }
        quotation.setStatus("SENT_TO_CUSTOMER");
        quotation.setSentAt(LocalDateTime.now(VIETNAM_ZONE));
        quotation.setUpdatedAt(LocalDateTime.now(VIETNAM_ZONE));
        markAsCurrent(quotation);
        ServiceQuotation saved = quotationRepository.save(quotation);
        if (Set.of("INTAKE", "INSPECTING").contains(jobCard.getStatus())) {
            transitionJobCard(jobCard, "QUOTED", "SERVICE_ADVISOR");
        }
        return saved;
    }

    @Transactional
    public ServiceQuotation generate(UUID jobCardId, GenerateQuotationRequest request) {
        if (!jobCardRepository.existsById(jobCardId)) {
            throw new BusinessException(HttpStatus.NOT_FOUND, "JOB_CARD_NOT_FOUND",
                    "Không tìm thấy phiếu sửa chữa.");
        }
        if (request == null || request.getParts() == null) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "QUOTATION_PARTS_REQUIRED",
                    "Danh sách phụ tùng là bắt buộc.");
        }
        BigDecimal taxRate = request.getTaxRate() == null ? BigDecimal.ZERO : request.getTaxRate();
        validateTaxRate(taxRate);
        List<QuotationPart> catalogPricedParts = request.getParts().stream()
                .map(part -> priceFromCatalog(jobCardId, part))
                .toList();
        BigDecimal partsCost = catalogPricedParts.stream()
                .filter(part -> isBillableToCustomerOnGenerate(part))
                .map(this::partTotal)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);
        validatePartsCost(partsCost);
        ServiceQuotation quotation = generate(jobCardId, partsCost, taxRate);
        try {
            quotation.setPartsItems(objectMapper.writeValueAsString(catalogPricedParts));
            return quotationRepository.save(quotation);
        } catch (JsonProcessingException exception) {
            throw new BusinessException(HttpStatus.INTERNAL_SERVER_ERROR, "QUOTATION_SERIALIZATION_FAILED",
                    "Không thể lưu danh sách phụ tùng vào báo giá.", exception);
        }
    }

    private QuotationPart priceFromCatalog(UUID jobCardId, QuotationPart requestedPart) {
        if (requestedPart == null || requestedPart.getPartNumber() == null
                || requestedPart.getPartNumber().isBlank()
                || requestedPart.getQuantity() == null || requestedPart.getQuantity() <= 0) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "QUOTATION_PARTS_INVALID",
                    "Mỗi phụ tùng cần mã hàng và số lượng lớn hơn 0.");
        }
        if (requestedPart.getTaskId() != null) {
            jobTaskRepository.findById(requestedPart.getTaskId())
                    .filter(task -> jobCardId.equals(task.getJobCardId()))
                    .orElseThrow(() -> new BusinessException(HttpStatus.BAD_REQUEST,
                            "QUOTATION_PARTS_INVALID",
                            "Phụ tùng phải được liên kết với task thuộc phiếu sửa chữa hiện tại."));
        }
        String requestedPartNumber = requestedPart.getPartNumber().trim();
        PartsCatalogItemDTO catalogItem = partsClient.getPartCatalogItem(requestedPartNumber);
        if (catalogItem == null
                || catalogItem.partNumber() == null
                || !catalogItem.partNumber().equalsIgnoreCase(requestedPartNumber)
                || catalogItem.partName() == null
                || catalogItem.retailPrice() == null
                || catalogItem.retailPrice().signum() < 0
                || catalogItem.status() == null) {
            throw new BusinessException(HttpStatus.BAD_GATEWAY, "PARTS_CATALOG_INVALID_RESPONSE",
                    "Parts service trả về thông tin phụ tùng không hợp lệ.");
        }
        if (!"ACTIVE".equalsIgnoreCase(catalogItem.status())) {
            throw new BusinessException(HttpStatus.UNPROCESSABLE_ENTITY, "PART_NOT_ACTIVE",
                    "Phụ tùng " + catalogItem.partNumber() + " đã ngừng kinh doanh.");
        }

        QuotationPart pricedPart = new QuotationPart();
        pricedPart.setPartNumber(catalogItem.partNumber());
        pricedPart.setPartName(catalogItem.partName());
        pricedPart.setQuantity(requestedPart.getQuantity());
        pricedPart.setUnitPrice(catalogItem.retailPrice().setScale(2, RoundingMode.HALF_UP));
        pricedPart.setTaskId(requestedPart.getTaskId());
        return pricedPart;
    }

    private boolean isBillableToCustomerOnGenerate(QuotationPart part) {
        if (part == null) {
            return false;
        }
        if (part.getTaskId() == null) {
            return true;
        }
        return jobTaskRepository.findById(part.getTaskId())
                .map(QuotationLineEligibility::isQuotableTask)
                .orElse(true);
    }

    private BigDecimal partTotal(QuotationPart part) {
        if (part.getQuantity() == null || part.getQuantity() <= 0
                || part.getUnitPrice() == null || part.getUnitPrice().signum() < 0) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "QUOTATION_PARTS_INVALID",
                    "Số lượng phụ tùng phải lớn hơn 0 và đơn giá không được âm.");
        }
        return part.getUnitPrice().multiply(BigDecimal.valueOf(part.getQuantity()));
    }

    private void validatePartsCost(BigDecimal partsCost) {
        if (partsCost.signum() < 0) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "QUOTATION_PARTS_COST_INVALID",
                    "Tổng tiền phụ tùng không được âm.");
        }
    }

    private void validateTaxRate(BigDecimal taxRate) {
        if (taxRate.signum() < 0 || taxRate.compareTo(BigDecimal.ONE) > 0) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "QUOTATION_TAX_RATE_INVALID",
                    "Thuế suất phải nằm trong khoảng từ 0 đến 1.");
        }
    }

    private ServiceQuotation latestApprovedQuotation(UUID jobCardId) {
        return quotationRepository.findByJobCardIdAndStatus(jobCardId, "APPROVED").stream()
                .max(Comparator.comparing(
                        ServiceQuotation::getCustomerApprovedAt,
                        Comparator.nullsFirst(Comparator.naturalOrder())))
                .orElse(null);
    }

    private List<QuotationPart> readParts(ServiceQuotation quotation) {
        try {
            if (quotation.getPartsItems() == null || quotation.getPartsItems().isBlank()) {
                return List.of();
            }
            return objectMapper.readValue(quotation.getPartsItems(),
                    objectMapper.getTypeFactory().constructCollectionType(List.class, QuotationPart.class));
        } catch (Exception exception) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "QUOTATION_PARTS_INVALID",
                    "Báo giá chứa danh sách phụ tùng không hợp lệ.", exception);
        }
    }

    private PartsReservationItemDTO toReservationItem(QuotationPart part) {
        if (part.getPartNumber() == null || part.getPartNumber().isBlank()
                || part.getQuantity() == null || part.getQuantity() <= 0) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "QUOTATION_PARTS_INVALID",
                    "Mỗi phụ tùng cần mã hàng và số lượng lớn hơn 0.");
        }
        return new PartsReservationItemDTO(part.getPartNumber().trim(), part.getQuantity());
    }

    @Transactional
    public ServiceQuotation rejectAsActor(
            UUID quotationId, String reason, Authentication authentication, String authorization) {
        if (authentication == null || !authentication.isAuthenticated()) {
            throw new BusinessException(HttpStatus.FORBIDDEN, "QUOTATION_APPROVAL_FORBIDDEN",
                    "Không xác định được người thực hiện.");
        }
        UUID customerId = WorkshopCustomerIdentity.customerId(authentication);
        boolean serviceAdvisor = authentication.getAuthorities().stream()
                .anyMatch(authority -> "ROLE_SERVICE_ADVISOR".equals(authority.getAuthority()));
        if (customerId == null && !serviceAdvisor) {
            throw new BusinessException(HttpStatus.FORBIDDEN, "QUOTATION_APPROVAL_FORBIDDEN",
                    "Chỉ khách hàng hoặc Cố vấn dịch vụ được từ chối báo giá.");
        }
        return reject(quotationId, reason, customerId, customerId == null, authorization);
    }

    private ServiceQuotation reject(
            UUID quotationId, String reason, UUID customerId, boolean counter, String authorization) {
        ServiceQuotation quotation = quotationRepository.findById(quotationId)
                .orElseThrow(this::quotationNotFound);
        com.mekong.workshop.entity.JobCard jobCard = lockJobCardForQuotation(quotation.getJobCardId());
        quotation = quotationRepository.findByIdForUpdate(quotationId)
                .orElseThrow(this::quotationNotFound);
        validateCustomerOwnership(quotation.getJobCardId(), customerId);
        if (!List.of("DRAFT", "SENT_TO_CUSTOMER", "PARTIALLY_APPROVED").contains(quotation.getStatus())
                || ("DRAFT".equals(quotation.getStatus()) && customerId != null)) {
            throw new BusinessException(HttpStatus.CONFLICT, "QUOTATION_INVALID_STATE",
                    "Báo giá vừa thay đổi trạng thái. Vui lòng tải lại báo giá.");
        }
        if (counter) {
            assertCounterMayAct(quotation, true, authorization);
        }
        quotation.setStatus("REJECTED");
        quotation.setRejectionReason(reason == null || reason.isBlank()
                ? "Rejected by customer" : reason.trim());
        quotation.setCustomerRejectedAt(LocalDateTime.now(VIETNAM_ZONE));
        quotation.setUpdatedAt(LocalDateTime.now(VIETNAM_ZONE));
        statusHistoryRepository.save(new JobCardStatusHistory(null, quotation.getJobCardId(),
                "QUOTATION_REJECTED", LocalDateTime.now(VIETNAM_ZONE),
                customerId == null ? "system" : customerId.toString()));
        markAsCurrent(quotation);
        ServiceQuotation saved = quotationRepository.save(quotation);
        LocalDateTime decidedAt = LocalDateTime.now(VIETNAM_ZONE);
        List<JobTask> tasks = jobTaskRepository.findByJobCardId(quotation.getJobCardId());
        for (JobTask task : tasks) {
            if ("CUSTOMER".equals(task.getBillingParty())
                    && "PENDING_APPROVAL".equals(task.getApprovalStatus())) {
                task.setApprovalStatus("REJECTED");
                task.setApprovalReason(quotation.getRejectionReason());
                task.setDecidedBy(customerId == null ? "SERVICE_ADVISOR" : customerId.toString());
                task.setDecidedAt(decidedAt);
                task.setDecisionSource(customerId == null ? "STAFF_ON_BEHALF" : "CUSTOMER_PORTAL");
            }
        }
        jobTaskRepository.saveAll(tasks);
        if ("QUOTED".equals(jobCard.getStatus())) {
            String reopenStatus = jobCard.getInspectionPackageCode() != null
                    || "GENERAL_REPAIR".equals(jobCard.getServiceType()) ? "INSPECTING" : "INTAKE";
            transitionJobCard(jobCard, reopenStatus,
                    customerId == null ? "SERVICE_ADVISOR" : "CUSTOMER");
        }
        return saved;
    }

    private void assertCounterMayAct(
            ServiceQuotation quotation, boolean counter, String authorization) {
        if (!counter || !"SENT_TO_CUSTOMER".equals(quotation.getStatus())) {
            return;
        }
        UUID customerId = jobCardRepository.findById(quotation.getJobCardId())
                .map(com.mekong.workshop.entity.JobCard::getCustomerId)
                .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND, "JOB_CARD_NOT_FOUND",
                        "Không tìm thấy phiếu sửa chữa."));
        if (identityCustomerClient.hasPortalAccount(customerId, authorization)) {
            throw new BusinessException(HttpStatus.CONFLICT, "CUSTOMER_ACTION_REQUIRED",
                    "Khách hàng có tài khoản portal; vui lòng yêu cầu khách duyệt hoặc từ chối trên portal.",
                    java.util.Map.of("customerId", customerId));
        }
    }

    private void markAsCurrent(ServiceQuotation quotation) {
        List<ServiceQuotation> quotations = quotationRepository.findByJobCardId(quotation.getJobCardId());
        boolean changed = false;
        for (ServiceQuotation existing : quotations) {
            boolean shouldBeCurrent = existing.getId().equals(quotation.getId());
            if (existing.isCurrent() != shouldBeCurrent) {
                existing.setCurrent(shouldBeCurrent);
                changed = true;
            }
        }
        if (changed) {
            quotationRepository.saveAll(quotations);
        } else {
            quotation.setCurrent(true);
        }
    }

    private void validateCustomerOwnership(UUID jobCardId, UUID customerId) {
        if (customerId == null) {
            return;
        }
        boolean ownsJobCard = jobCardRepository.findById(jobCardId)
                .map(jobCard -> customerId.equals(jobCard.getCustomerId()))
                .orElse(false);
        if (!ownsJobCard) {
            throw new BusinessException(HttpStatus.NOT_FOUND, "JOB_CARD_NOT_FOUND",
                    "Không tìm thấy phiếu sửa chữa.");
        }
    }

    private com.mekong.workshop.entity.JobCard lockJobCardForQuotation(UUID jobCardId) {
        com.mekong.workshop.entity.JobCard jobCard = jobCardRepository.findByIdForUpdate(jobCardId)
                .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND, "JOB_CARD_NOT_FOUND",
                        "Không tìm thấy phiếu sửa chữa."));
        if (List.of("COMPLETED", "CLOSED", "CANCELLED", "PAYMENT_PENDING", "INSPECTION_COMPLETED")
                .contains(jobCard.getStatus())) {
            throw new BusinessException(HttpStatus.CONFLICT, "JOB_CARD_INVALID_STATE",
                    "Không thể thay đổi báo giá cho Job Card đã đóng hoặc đang thanh toán.");
        }
        return jobCard;
    }

    private void transitionJobCard(
            com.mekong.workshop.entity.JobCard card, String status, String changedBy) {
        if (status.equals(card.getStatus())) {
            return;
        }
        if ("CUSTOMER_APPROVED".equals(status) && !"QUOTED".equals(card.getStatus())) {
            return;
        }
        if ("QUOTED".equals(status) && !Set.of("INTAKE", "INSPECTING").contains(card.getStatus())) {
            return;
        }
        card.setStatus(status);
        jobCardRepository.save(card);
        JobCardStatusHistory history = new JobCardStatusHistory();
        history.setJobCardId(card.getId());
        history.setStatus(status);
        history.setChangedAt(LocalDateTime.now(VIETNAM_ZONE));
        history.setChangedBy(changedBy);
        statusHistoryRepository.save(history);
    }

    private void requireInspectionResults(UUID jobCardId) {
        com.mekong.workshop.entity.JobCard card = jobCardRepository.findById(jobCardId)
                .orElseThrow(this::jobCardNotFound);
        if (card.getInspectionPackageCode() != null) {
            com.mekong.workshop.entity.InspectionReport report = inspectionReportRepository == null
                    ? null : inspectionReportRepository.findFirstByJobCardIdOrderByCreatedAtDesc(jobCardId)
                            .filter(item -> "ACCEPTED".equals(item.getStatus())).orElse(null);
            if (report == null) {
                throw new BusinessException(HttpStatus.CONFLICT, "INSPECTION_REPORT_NOT_ACCEPTED",
                        "Cần có báo cáo kiểm tra được Quản đốc nghiệm thu trước khi gửi báo giá.");
            }
            if (inspectionReportItemRepository.findByInspectionReportIdOrderBySystemGroupCodeAscItemNameAsc(
                    report.getId()).stream().anyMatch(item -> "NOT_CHECKED".equals(item.getStatus()))) {
                throw new BusinessException(HttpStatus.CONFLICT, "INSPECTION_REPORT_INCOMPLETE",
                        "Báo cáo kiểm tra còn hạng mục chưa kiểm tra.");
            }
            return;
        }
        List<JobTask> diagnosis = jobTaskRepository.findByJobCardId(jobCardId).stream()
                .filter(task -> "DIAGNOSIS".equals(task.getTaskType()))
                .filter(task -> !"CANCELLED".equals(task.getStatus()))
                .toList();
        if (diagnosis.isEmpty()) {
            throw new BusinessException(HttpStatus.CONFLICT, "INSPECTION_DIAGNOSIS_TASKS_EMPTY",
                    "Không còn task chẩn đoán đang hoạt động.");
        }
        if (diagnosis.stream().anyMatch(task ->
                !"FINISHED".equals(task.getStatus()) || task.getNotes() == null || task.getNotes().isBlank())) {
            throw new BusinessException(HttpStatus.CONFLICT, "INSPECTION_RESULT_REQUIRED",
                    "Cần hoàn tất và ghi kết quả các task chẩn đoán trước khi gửi báo giá.");
        }
    }

    private void recalculateQuotationTotals(ServiceQuotation quotation, List<JobTask> tasks) {
        BigDecimal previousParts = quotation.getTotalPartsCost() == null
                ? BigDecimal.ZERO : quotation.getTotalPartsCost();
        BigDecimal parts = previousParts;
        List<QuotationPart> quotationParts = readParts(quotation);
        if (!quotationParts.isEmpty()) {
            parts = QuotationLineEligibility.eligibleParts(quotationParts, tasks).stream()
                    .map(this::partTotal)
                    .reduce(BigDecimal.ZERO, BigDecimal::add)
                    .setScale(2, RoundingMode.HALF_UP);
        }
        BigDecimal inspectionFee = quotation.getTotalInspectionFee() == null
                ? BigDecimal.ZERO : quotation.getTotalInspectionFee();
        BigDecimal oldSubtotal = (quotation.getTotalLaborCost() == null
                ? BigDecimal.ZERO : quotation.getTotalLaborCost()).add(previousParts).add(inspectionFee);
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
        BigDecimal labor = tasks.stream()
                .filter(QuotationLineEligibility::isEligibleTask)
                .map(task -> task.getStandardLaborHours().multiply(task.getHourlyRate()))
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);
        BigDecimal tax = labor.add(parts).add(inspectionFee).multiply(taxRate)
                .setScale(2, RoundingMode.HALF_UP);
        quotation.setTotalLaborCost(labor);
        quotation.setTotalPartsCost(parts.setScale(2, RoundingMode.HALF_UP));
        quotation.setTaxRate(taxRate);
        quotation.setTaxAmount(tax);
        quotation.setGrandTotal(labor.add(parts).add(inspectionFee).add(tax)
                .setScale(2, RoundingMode.HALF_UP));
    }

    private BusinessException quotationNotFound() {
        return new BusinessException(HttpStatus.NOT_FOUND, "QUOTATION_NOT_FOUND",
                "Không tìm thấy báo giá.");
    }

    private BusinessException jobCardNotFound() {
        return new BusinessException(HttpStatus.NOT_FOUND, "JOB_CARD_NOT_FOUND",
                "Không tìm thấy phiếu sửa chữa.");
    }
}
