package com.mekong.workshop.service;

import com.mekong.workshop.dto.JobCardResponse;
import com.mekong.workshop.dto.JobCardStatusHistoryDTO;
import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.JobCardIntakePhoto;
import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.entity.ServiceQuotation;
import com.mekong.workshop.entity.WorkshopPersonnel;
import com.mekong.workshop.repository.JobCardIntakePhotoRepository;
import com.mekong.workshop.repository.JobCardStatusHistoryRepository;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.ServiceBayRepository;
import com.mekong.workshop.repository.ServiceQuotationRepository;
import com.mekong.workshop.repository.WorkshopPersonnelRepository;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class JobCardResponseMapper {

    private static final List<String> ACTIVE_TASK_STATUSES = List.of("DISPATCHED", "IN_PROGRESS", "PAUSED");
    private static final ZoneOffset VIETNAM_OFFSET = ZoneOffset.ofHours(7);

    private final JobTaskRepository jobTaskRepository;
    private final ServiceBayRepository serviceBayRepository;
    private final WorkshopPersonnelRepository personnelRepository;
    private final JobCardStatusHistoryRepository statusHistoryRepository;
    private final ServiceQuotationRepository quotationRepository;
    private final JobCardIntakePhotoRepository intakePhotoRepository;
    private final MinioStorageService minioStorageService;

    public JobCardResponseMapper(JobTaskRepository jobTaskRepository,
                                 ServiceBayRepository serviceBayRepository,
                                 WorkshopPersonnelRepository personnelRepository,
                                 JobCardStatusHistoryRepository statusHistoryRepository,
                                 ServiceQuotationRepository quotationRepository,
                                 JobCardIntakePhotoRepository intakePhotoRepository,
                                 MinioStorageService minioStorageService) {
        this.jobTaskRepository = jobTaskRepository;
        this.serviceBayRepository = serviceBayRepository;
        this.personnelRepository = personnelRepository;
        this.statusHistoryRepository = statusHistoryRepository;
        this.quotationRepository = quotationRepository;
        this.intakePhotoRepository = intakePhotoRepository;
        this.minioStorageService = minioStorageService;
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
                                history.getStatus(),
                                toVietnamOffset(history.getChangedAt()),
                                history.getChangedBy()))
                        .toList();

        return new JobCardResponse(
                jobCard.getId(),
                jobCard.getJobCardNumber(),
                jobCard.getReceptionId(),
                jobCard.getVehicleVariantId(),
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
                toVietnamOffset(jobCard.getStartTime()),
                toVietnamOffset(jobCard.getEndTime()),
                toVietnamOffset(jobCard.getCreatedAt()),
                toVietnamOffset(jobCard.getPromisedAt()),
                bayNumber,
                advisorName,
                technicianNames,
                statusHistory,
                jobCard.getCancelledReason(),
                personnelById.containsKey(jobCard.getServiceAdvisorId())
                        ? personnelById.get(jobCard.getServiceAdvisorId()).getPhone() : null,
                quotationRepository.findByJobCardId(jobCard.getId()).stream()
                        .filter(ServiceQuotation::isCurrent)
                        .map(ServiceQuotation::getId)
                        .findFirst().orElse(null),
                intakePhotoRepository.findByJobCardIdOrderByCreatedAtAsc(jobCard.getId()).stream()
                        .map(photo -> minioStorageService.publicUrlForObject(photo.getObjectKey()))
                        .toList());
    }

    public List<JobCardResponse> toResponses(List<JobCard> jobCards) {
        return jobCards.stream().map(this::toResponse).toList();
    }

    private static OffsetDateTime toVietnamOffset(LocalDateTime dateTime) {
        return dateTime == null ? null : dateTime.atOffset(VIETNAM_OFFSET);
    }
}