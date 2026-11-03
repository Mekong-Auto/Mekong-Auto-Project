package com.mekong.workshop.service;

import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.entity.ServiceQuotation;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.ServiceQuotationRepository;
import org.springframework.stereotype.Service;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@Service
public class ServiceQuotationService {

    private final ServiceQuotationRepository quotationRepository;
    private final JobTaskRepository jobTaskRepository;

    public ServiceQuotationService(ServiceQuotationRepository quotationRepository,
                                   JobTaskRepository jobTaskRepository) {
        this.quotationRepository = quotationRepository;
        this.jobTaskRepository = jobTaskRepository;
    }

    public ServiceQuotation generate(UUID jobCardId, BigDecimal partsCost, BigDecimal taxRate) {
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

        ServiceQuotation quotation = new ServiceQuotation();
        quotation.setJobCardId(jobCardId);
        quotation.setTotalLaborCost(laborCost);
        quotation.setTotalPartsCost(safePartsCost.setScale(2, RoundingMode.HALF_UP));
        quotation.setTaxAmount(taxAmount);
        quotation.setGrandTotal(grandTotal);
        quotation.setStatus("DRAFT");
        return quotationRepository.save(quotation);
    }

    public List<ServiceQuotation> getByJobCard(UUID jobCardId) {
        return quotationRepository.findByJobCardId(jobCardId);
    }

    public ServiceQuotation approve(UUID quotationId) {
        ServiceQuotation quotation = quotationRepository.findById(quotationId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Quotation not found"));
        if (!List.of("DRAFT", "SENT_TO_CUSTOMER", "PARTIALLY_APPROVED").contains(quotation.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Only DRAFT, SENT_TO_CUSTOMER, or PARTIALLY_APPROVED quotations can be approved");
        }
        quotation.setStatus("APPROVED");
        quotation.setCustomerApprovedAt(LocalDateTime.now());
        return quotationRepository.save(quotation);
    }
}
