package com.mekong.workshop.service;

import com.mekong.workshop.dto.JobCardResponse;
import com.mekong.workshop.dto.JobCardStatusHistoryDTO;
import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.entity.WorkshopPersonnel;
import com.mekong.workshop.repository.JobCardStatusHistoryRepository;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.ServiceBayRepository;
import com.mekong.workshop.repository.WorkshopPersonnelRepository;
import com.mekong.workshop.repository.ServiceQuotationRepository;
import com.mekong.workshop.repository.JobCardIntakePhotoRepository;
import org.springframework.stereotype.Service;
import org.springframework.beans.factory.annotation.Autowired;

import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.time.ZoneId;
import java.time.LocalDateTime;

@Service
public class JobCardResponseMapper {

    private static final List<String> ACTIVE_TASK_STATUSES = List.of("DISPATCHED", "IN_PROGRESS", "PAUSED");

    private final JobTaskRepository jobTaskRepository;
    private final ServiceBayRepository serviceBayRepository;
    private final WorkshopPersonnelRepository personnelRepository;
    private final JobCardStatusHistoryRepository statusHistoryRepository;
    private final ServiceQuotationRepository quotationRepository;
    private final JobCardIntakePhotoRepository intakePhotoRepository;

    @Autowired
    public JobCardResponseMapper(JobTaskRepository jobTaskRepository,
                                 ServiceBayRepository serviceBayRepository,
                                 WorkshopPersonnelRepository personnelRepository,
                                 JobCardStatusHistoryRepository statusHistoryRepository,
                                 ServiceQuotationRepository quotationRepository,
                                 JobCardIntakePhotoRepository intakePhotoRepository) {
        this.jobTaskRepository = jobTaskRepository;
        this.serviceBayRepository = serviceBayRepository;
        this.personnelRepository = personnelRepository;
        this.statusHistoryRepository = statusHistoryRepository;
        this.quotationRepository = quotationRepository;
        this.intakePhotoRepository = intakePhotoRepository;
    }

    public JobCardResponseMapper(JobTaskRepository jobTaskRepository,
                                 ServiceBayRepository serviceBayRepository,
                                 WorkshopPersonnelRepository personnelRepository,
                                 JobCardStatusHistoryRepository statusHistoryRepository) {
        this(jobTaskRepository, serviceBayRepository, personnelRepository, statusHistoryRepository,
                null, null);
    }

    public JobCardResponse toResponse(JobCard jobCard) {
        List<JobTask> tasks = jobTaskRepository.findByJobCardId(jobCard.getId()).stream()
                .sorted(Comparator.comparing(JobTask::getTaskName)
                        .thenComparing(JobTask::getId, Comparator.nullsLast(Comparator.naturalOrder())))
                .toList();

        Short bayId = tasks.stream()
                .filter(task -> task.getStatus() != null && ACTIVE_TASK_STATUSES.contains(task.getStatus()))
                .map(JobTask::getBayId)
                .filter(id -> id != null)
                .findFirst()
                .orElseGet(() -> tasks.stream()
                        .map(JobTask::getBayId)
                        .filter(id -> id != null)
                        .findFirst()
                        .orElse(null));
        String bayNumber = bayId == null
                ? null
                : serviceBayRepository.findById(bayId).map(bay -> bay.getBayNumber()).orElse(null);

        LinkedHashSet<UUID> personnelIds = new LinkedHashSet<>();
        if (jobCard.getServiceAdvisorId() != null) {
            personnelIds.add(jobCard.getServiceAdvisorId());
        }
        tasks.stream().map(JobTask::getTechnicianId)
                .filter(id -> id != null)
                .forEach(personnelIds::add);
        Map<UUID, WorkshopPersonnel> personnelById = personnelRepository.findAllById(personnelIds).stream()
                .collect(Collectors.toMap(WorkshopPersonnel::getId, Function.identity()));

        String advisorName = personnelById.containsKey(jobCard.getServiceAdvisorId())
                ? personnelById.get(jobCard.getServiceAdvisorId()).getFullName()
                : null;
        List<String> technicianNames = tasks.stream()
                .map(JobTask::getTechnicianId)
                .filter(id -> id != null && personnelById.containsKey(id))
                .map(id -> personnelById.get(id).getFullName())
                .distinct()
                .toList();
        List<JobCardStatusHistoryDTO> statusHistory =
                statusHistoryRepository.findByJobCardIdOrderByChangedAtAscIdAsc(jobCard.getId()).stream()
                        .map(history -> new JobCardStatusHistoryDTO(
                                history.getStatus(), history.getChangedAt(), history.getChangedBy()))
                        .toList();

        return new JobCardResponse(
                jobCard.getId(),
                jobCard.getJobCardNumber(),
                jobCard.getVin(),
                jobCard.getCustomerId(),
                jobCard.getServiceAdvisorId(),
                jobCard.getForemanId(),
                jobCard.getIntakeOdometer(),
                jobCard.getFuelLevel(),
                jobCard.getIntakeImages(),
                jobCard.getInitialSymptoms(),
                jobCard.getServiceType(),
                jobCard.getStatus(),
                jobCard.getStartTime(),
                jobCard.getEndTime(),
                jobCard.getCreatedAt(),
                jobCard.getPromisedAt(),
                bayNumber,
                advisorName,
                technicianNames,
                statusHistory,
                jobCard.getCancelledReason(),
                personnelById.containsKey(jobCard.getServiceAdvisorId())
                        ? personnelById.get(jobCard.getServiceAdvisorId()).getPhone() : null,
                quotationRepository == null ? null : quotationRepository.findByJobCardId(jobCard.getId()).stream()
                        .filter(com.mekong.workshop.entity.ServiceQuotation::isCurrent)
                        .map(com.mekong.workshop.entity.ServiceQuotation::getId)
                        .findFirst().orElse(null),
                intakePhotoRepository == null ? List.of() : intakePhotoRepository
                        .findByJobCardIdOrderByCreatedAtAsc(jobCard.getId()).stream()
                        .map(com.mekong.workshop.entity.JobCardIntakePhoto::getPhotoUrl)
                        .toList());
    }

    public List<JobCardResponse> toResponses(List<JobCard> jobCards) {
        return jobCards.stream().map(this::toResponse).toList();
    }
}
