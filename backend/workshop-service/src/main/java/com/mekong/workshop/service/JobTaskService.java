package com.mekong.workshop.service;

import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.ServiceBayRepository;
import com.mekong.workshop.repository.ServiceQuotationRepository;
import com.mekong.workshop.repository.WorkshopPersonnelRepository;
import com.mekong.workshop.entity.ServiceQuotation;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Service
public class JobTaskService {

    private static final List<String> RESOURCE_OCCUPYING_STATUSES =
            List.of("DISPATCHED", "IN_PROGRESS", "PAUSED");

    private final JobTaskRepository jobTaskRepository;
    private final ServiceQuotationRepository quotationRepository;
    private final ServiceBayRepository serviceBayRepository;
    private final WorkshopPersonnelRepository personnelRepository;

    @Autowired
    public JobTaskService(JobTaskRepository jobTaskRepository,
                          ServiceQuotationRepository quotationRepository,
    ServiceBayRepository serviceBayRepository,
    WorkshopPersonnelRepository personnelRepository) {
        this.jobTaskRepository = jobTaskRepository;
        this.quotationRepository = quotationRepository;
        this.serviceBayRepository = serviceBayRepository;
        this.personnelRepository = personnelRepository;
    }

    public JobTaskService(JobTaskRepository jobTaskRepository,
                          ServiceQuotationRepository quotationRepository,
                          ServiceBayRepository serviceBayRepository) {
        this(jobTaskRepository, quotationRepository, serviceBayRepository, null);
    }

    public JobTask create(UUID jobCardId, JobTask task) {
        task.setJobCardId(jobCardId);
        if (task.getStatus() == null || task.getStatus().isBlank()) {
            task.setStatus("PENDING");
        }
        return jobTaskRepository.save(task);
    }

    public List<JobTask> getByJobCard(UUID jobCardId) {
        return enrich(jobTaskRepository.findByJobCardId(jobCardId));
    }

    public List<JobTask> getByTechnician(UUID technicianId) {
        return enrich(technicianId == null
                ? jobTaskRepository.findAll()
                : jobTaskRepository.findByTechnicianId(technicianId));
    }

    private List<JobTask> enrich(List<JobTask> tasks) {
        return tasks.stream().peek(task -> {
            if (personnelRepository != null && task.getTechnicianId() != null) {
                personnelRepository.findById(task.getTechnicianId())
                        .ifPresent(person -> task.setTechnicianName(person.getFullName()));
            }
            if (task.getBayId() != null) {
                serviceBayRepository.findById(task.getBayId())
                        .ifPresent(bay -> task.setBayNumber(bay.getBayNumber()));
            }
        }).toList();
    }

    public JobTask updateStatus(UUID taskId, String status) {
        JobTask task = jobTaskRepository.findById(taskId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Job task not found"));
        return updateStatus(task, status);
    }

    public JobTask updateStatus(UUID jobCardId, UUID taskId, String status) {
        JobTask task = jobTaskRepository.findById(taskId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Job task not found"));
        if (!jobCardId.equals(task.getJobCardId())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Job task does not belong to the specified job card");
        }
        return updateStatus(task, status);
    }

    private JobTask updateStatus(JobTask task, String status) {
        if (status == null || status.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Status is required");
        }
        String normalizedStatus = "COMPLETED".equalsIgnoreCase(status) ? "FINISHED" : status.toUpperCase(Locale.ROOT);
        if (!List.of("PENDING", "DISPATCHED", "IN_PROGRESS", "PAUSED", "FINISHED").contains(normalizedStatus)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid job task status: " + status);
        }
        task.setStatus(normalizedStatus);

        if ("IN_PROGRESS".equals(normalizedStatus) && task.getStartedAt() == null) {
            task.setStartedAt(LocalDateTime.now());
        }
        if ("FINISHED".equals(normalizedStatus)) {
            task.setFinishedAt(LocalDateTime.now());
        }
        JobTask saved = jobTaskRepository.save(task);
        if ("FINISHED".equals(normalizedStatus)) {
            recalculateLaborAndQuotation(saved.getJobCardId());
        }
        return saved;
    }

    public JobTask assign(UUID jobCardId, UUID taskId, UUID technicianId, Short bayId) {
        JobTask task = jobTaskRepository.findById(taskId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Job task not found"));
        if (!jobCardId.equals(task.getJobCardId())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Job task does not belong to the specified job card");
        }
        if (bayId != null && !serviceBayRepository.existsByIdAndActiveTrue(bayId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Khoang sửa chữa không tồn tại hoặc không hoạt động");
        }
        if (technicianId != null && jobTaskRepository.existsByTechnicianIdAndStatusInAndIdNot(
                technicianId, RESOURCE_OCCUPYING_STATUSES, taskId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Kỹ thuật viên đang bận");
        }
        if (bayId != null && jobTaskRepository.existsByBayIdAndStatusInAndIdNot(
                bayId, RESOURCE_OCCUPYING_STATUSES, taskId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Khoang sửa chữa đang bận");
        }
        if (technicianId != null) {
            task.setTechnicianId(technicianId);
        }
        if (bayId != null) {
            task.setBayId(bayId);
        }
        return jobTaskRepository.save(task);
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

    public JobTask complete(UUID taskId) {
        return updateStatus(taskId, "FINISHED");
    }

    public JobTask complete(UUID jobCardId, UUID taskId) {
        return updateStatus(jobCardId, taskId, "FINISHED");
    }
}
