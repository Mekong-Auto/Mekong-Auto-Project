package com.mekong.workshop.service;

import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.entity.ServiceQuotation;
import com.mekong.workshop.dto.GenerateQuotationRequest;
import com.mekong.workshop.dto.QuotationPart;
import com.mekong.workshop.dto.PartsReservationItemDTO;
import com.mekong.workshop.dto.PartsReservationRequest;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.ServiceQuotationRepository;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.JobCardStatusHistoryRepository;
import com.mekong.workshop.entity.JobCardStatusHistory;
import org.springframework.stereotype.Service;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import java.util.Comparator;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.exception.BusinessException;

@Service
public class ServiceQuotationService {
    private static final ZoneId VIETNAM_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private final ServiceQuotationRepository quotationRepository;
    private final JobTaskRepository jobTaskRepository;
    private final JobCardRepository jobCardRepository;
    private final ObjectMapper objectMapper;
    private final PartsClient partsClient;
    private final JobCardStatusHistoryRepository statusHistoryRepository;

    @Autowired
    public ServiceQuotationService(ServiceQuotationRepository quotationRepository,
                                   JobTaskRepository jobTaskRepository,
                                   JobCardRepository jobCardRepository,
                                   ObjectMapper objectMapper,
                                   PartsClient partsClient,
                                   JobCardStatusHistoryRepository statusHistoryRepository) {
        this.quotationRepository = quotationRepository;
        this.jobTaskRepository = jobTaskRepository;
        this.jobCardRepository = jobCardRepository;
        this.objectMapper = objectMapper;
        this.partsClient = partsClient;
        this.statusHistoryRepository = statusHistoryRepository;
    }

    public ServiceQuotationService(ServiceQuotationRepository quotationRepository,
                                   JobTaskRepository jobTaskRepository,
                                   JobCardRepository jobCardRepository,
                                   ObjectMapper objectMapper,
                                   PartsClient partsClient) {
        this(quotationRepository, jobTaskRepository, jobCardRepository, objectMapper, partsClient, null);
    }

    @Transactional
    public ServiceQuotation generate(UUID jobCardId, BigDecimal partsCost, BigDecimal taxRate) {
        if (!jobCardRepository.existsById(jobCardId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Job card not found");
        }
        List<JobTask> tasks = jobTaskRepository.findByJobCardId(jobCardId);
        BigDecimal laborCost = tasks.stream()
                .map(task -> task.getStandardLaborHours().multiply(task.getHourlyRate()))
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);

        BigDecimal safePartsCost = partsCost == null ? BigDecimal.ZERO : partsCost;
        BigDecimal safeTaxRate = taxRate == null ? BigDecimal.ZERO : taxRate;
        BigDecimal taxAmount = laborCost.add(safePartsCost).multiply(safeTaxRate)
                .setScale(2, RoundingMode.HALF_UP);
        BigDecimal grandTotal = laborCost.add(safePartsCost).add(taxAmount)
                .setScale(2, RoundingMode.HALF_UP);

        List<ServiceQuotation> previous = quotationRepository.findByJobCardId(jobCardId);
        ServiceQuotation legacyApproved = latestApprovedQuotation(jobCardId);
        if (previous.isEmpty() && legacyApproved != null) {
            legacyApproved.setQuotationVersion((legacyApproved.getQuotationVersion() == null ? 1
                    : legacyApproved.getQuotationVersion()) + 1);
            legacyApproved.setStatus("DRAFT");
            legacyApproved.setCurrent(true);
            legacyApproved.setCustomerApprovedAt(null);
            legacyApproved.setRejectionReason(null);
            legacyApproved.setUpdatedAt(LocalDateTime.now(VIETNAM_ZONE));
            return quotationRepository.save(legacyApproved);
        }
        previous.forEach(existing -> existing.setCurrent(false));
        if (!previous.isEmpty()) {
            quotationRepository.saveAll(previous);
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
        quotation.setTaxAmount(taxAmount);
        quotation.setGrandTotal(grandTotal);
        quotation.setPartsItems("[]");
        quotation.setStatus("DRAFT");
        quotation.setUpdatedAt(LocalDateTime.now(VIETNAM_ZONE));
        return quotationRepository.save(quotation);
    }

    public List<ServiceQuotation> getByJobCard(UUID jobCardId, UUID customerId) {
        validateCustomerOwnership(jobCardId, customerId);
        return quotationRepository.findByJobCardId(jobCardId);
    }

    public ServiceQuotation getById(UUID quotationId, UUID customerId) {
        ServiceQuotation quotation = quotationRepository.findById(quotationId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Quotation not found"));
        validateCustomerOwnership(quotation.getJobCardId(), customerId);
        return quotation;
    }

    @org.springframework.transaction.annotation.Transactional
    public ServiceQuotation approve(UUID quotationId, UUID customerId) {
        ServiceQuotation quotation = quotationRepository.findById(quotationId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Quotation not found"));
        validateCustomerOwnership(quotation.getJobCardId(), customerId);
        if (!List.of("DRAFT", "SENT_TO_CUSTOMER", "PARTIALLY_APPROVED").contains(quotation.getStatus())
                || ("DRAFT".equals(quotation.getStatus()) && customerId != null)) {
            throw new BusinessException(HttpStatus.CONFLICT, "QUOTATION_INVALID_STATE",
                    "Báo giá vừa thay đổi trạng thái. Vui lòng tải lại báo giá.");
        }
        List<QuotationPart> quotationParts = readParts(quotation);
        if (quotationParts.isEmpty() && quotation.getTotalPartsCost().signum() > 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Itemized parts are required before approving a quotation with parts cost");
        }
        boolean reserved = false;
        if (!quotationParts.isEmpty()) {
            List<PartsReservationItemDTO> items = quotationParts.stream()
                    .map(this::toReservationItem)
                    .toList();
            partsClient.reserveParts(quotation.getJobCardId(), new PartsReservationRequest(
                    quotation.getId(),
                    quotation.getQuotationVersion(),
                    items,
                    "Quotation approved"));
            reserved = true;
        }
        quotation.setStatus("APPROVED");
        quotation.setCustomerApprovedAt(LocalDateTime.now(VIETNAM_ZONE));
        quotation.setUpdatedAt(LocalDateTime.now(VIETNAM_ZONE));
        markAsCurrent(quotation);
        try {
            return quotationRepository.save(quotation);
        } catch (RuntimeException exception) {
            if (reserved) {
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

    public ServiceQuotation send(UUID quotationId) {
        ServiceQuotation quotation = quotationRepository.findById(quotationId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Quotation not found"));
        if (!"DRAFT".equals(quotation.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Only DRAFT quotations can be sent to the customer");
        }
        quotation.setStatus("SENT_TO_CUSTOMER");
        quotation.setUpdatedAt(LocalDateTime.now(VIETNAM_ZONE));
        markAsCurrent(quotation);
        return quotationRepository.save(quotation);
    }

    @Transactional
    public ServiceQuotation generate(UUID jobCardId, GenerateQuotationRequest request) {
        if (!jobCardRepository.existsById(jobCardId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Job card not found");
        }
        if (request == null || request.getParts() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Parts list is required");
        }
        BigDecimal partsCost = request.getParts().stream()
                .map(this::partTotal)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);
        try {
            ServiceQuotation quotation = generate(jobCardId, partsCost,
                    request.getTaxRate() == null ? BigDecimal.ZERO : request.getTaxRate());
            quotation.setPartsItems(objectMapper.writeValueAsString(request.getParts()));
            return quotationRepository.save(quotation);
        } catch (ResponseStatusException exception) {
            throw exception;
        } catch (Exception exception) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid parts list", exception);
        }
    }

    private BigDecimal partTotal(QuotationPart part) {
        if (part.getQuantity() == null || part.getQuantity() <= 0
                || part.getUnitPrice() == null || part.getUnitPrice().signum() < 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Part quantity must be positive and unit price must not be negative");
        }
        return part.getUnitPrice().multiply(BigDecimal.valueOf(part.getQuantity()));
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
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Quotation contains an invalid parts list", exception);
        }
    }

    private PartsReservationItemDTO toReservationItem(QuotationPart part) {
        if (part.getPartNumber() == null || part.getPartNumber().isBlank()
                || part.getQuantity() == null || part.getQuantity() <= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Quotation parts require a partNumber and positive quantity");
        }
        return new PartsReservationItemDTO(part.getPartNumber().trim(), part.getQuantity());
    }

    public ServiceQuotation reject(UUID quotationId, String reason, UUID customerId) {
        ServiceQuotation quotation = quotationRepository.findById(quotationId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Quotation not found"));
        validateCustomerOwnership(quotation.getJobCardId(), customerId);
        if (!List.of("DRAFT", "SENT_TO_CUSTOMER", "PARTIALLY_APPROVED").contains(quotation.getStatus())
                || ("DRAFT".equals(quotation.getStatus()) && customerId != null)) {
            throw new BusinessException(HttpStatus.CONFLICT, "QUOTATION_INVALID_STATE",
                    "Báo giá vừa thay đổi trạng thái. Vui lòng tải lại báo giá.");
        }
        quotation.setStatus("REJECTED");
        quotation.setRejectionReason(reason == null || reason.isBlank()
                ? "Rejected by customer" : reason.trim());
        quotation.setCustomerRejectedAt(LocalDateTime.now(VIETNAM_ZONE));
        quotation.setUpdatedAt(LocalDateTime.now(VIETNAM_ZONE));
        if (statusHistoryRepository != null) {
            statusHistoryRepository.save(new JobCardStatusHistory(null, quotation.getJobCardId(),
                    "QUOTATION_REJECTED", LocalDateTime.now(VIETNAM_ZONE),
                    customerId == null ? "system" : customerId.toString()));
        }
        markAsCurrent(quotation);
        return quotationRepository.save(quotation);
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
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Job card not found");
        }
    }
}
