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
import org.springframework.stereotype.Service;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;
import java.util.Comparator;
import com.fasterxml.jackson.databind.ObjectMapper;

@Service
public class ServiceQuotationService {

    private final ServiceQuotationRepository quotationRepository;
    private final JobTaskRepository jobTaskRepository;
    private final JobCardRepository jobCardRepository;
    private final ObjectMapper objectMapper;
    private final PartsClient partsClient;

    public ServiceQuotationService(ServiceQuotationRepository quotationRepository,
                                   JobTaskRepository jobTaskRepository,
                                   JobCardRepository jobCardRepository,
                                   ObjectMapper objectMapper,
                                   PartsClient partsClient) {
        this.quotationRepository = quotationRepository;
        this.jobTaskRepository = jobTaskRepository;
        this.jobCardRepository = jobCardRepository;
        this.objectMapper = objectMapper;
        this.partsClient = partsClient;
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

        ServiceQuotation quotation = latestApprovedQuotation(jobCardId);
        if (quotation == null) {
            quotation = new ServiceQuotation();
            quotation.setQuotationVersion(1);
        } else {
            int currentVersion = quotation.getQuotationVersion() == null
                    ? 1 : quotation.getQuotationVersion();
            quotation.setQuotationVersion(currentVersion + 1);
            quotation.setCustomerApprovedAt(null);
            quotation.setRejectionReason(null);
        }
        quotation.setJobCardId(jobCardId);
        quotation.setTotalLaborCost(laborCost);
        quotation.setTotalPartsCost(safePartsCost.setScale(2, RoundingMode.HALF_UP));
        quotation.setTaxAmount(taxAmount);
        quotation.setGrandTotal(grandTotal);
        quotation.setPartsItems("[]");
        quotation.setStatus("DRAFT");
        return quotationRepository.save(quotation);
    }

    public List<ServiceQuotation> getByJobCard(UUID jobCardId, UUID customerId) {
        validateCustomerOwnership(jobCardId, customerId);
        return quotationRepository.findByJobCardId(jobCardId);
    }

    @org.springframework.transaction.annotation.Transactional
    public ServiceQuotation approve(UUID quotationId, UUID customerId) {
        ServiceQuotation quotation = quotationRepository.findById(quotationId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Quotation not found"));
        validateCustomerOwnership(quotation.getJobCardId(), customerId);
        if (!List.of("DRAFT", "SENT_TO_CUSTOMER", "PARTIALLY_APPROVED").contains(quotation.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Only DRAFT, SENT_TO_CUSTOMER, or PARTIALLY_APPROVED quotations can be approved");
        }
        List<QuotationPart> quotationParts = readParts(quotation);
        if (quotationParts.isEmpty() && quotation.getTotalPartsCost().signum() > 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Itemized parts are required before approving a quotation with parts cost");
        }
        if (!quotationParts.isEmpty()) {
            List<PartsReservationItemDTO> items = quotationParts.stream()
                    .map(this::toReservationItem)
                    .toList();
            partsClient.reserveParts(quotation.getJobCardId(), new PartsReservationRequest(
                    quotation.getId(),
                    quotation.getQuotationVersion(),
                    items,
                    "Quotation approved"));
        }
        quotation.setStatus("APPROVED");
        quotation.setCustomerApprovedAt(LocalDateTime.now());
        return quotationRepository.save(quotation);
    }

    public ServiceQuotation send(UUID quotationId) {
        ServiceQuotation quotation = quotationRepository.findById(quotationId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Quotation not found"));
        if (!"DRAFT".equals(quotation.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Only DRAFT quotations can be sent to the customer");
        }
        quotation.setStatus("SENT_TO_CUSTOMER");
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
        if ("APPROVED".equals(quotation.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Approved quotation cannot be rejected");
        }
        quotation.setStatus("REJECTED");
        quotation.setRejectionReason(reason == null || reason.isBlank()
                ? "Rejected by customer" : reason.trim());
        return quotationRepository.save(quotation);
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
