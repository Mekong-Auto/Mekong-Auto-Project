package com.mekong.workshop.service;

import com.mekong.workshop.dto.JobCardResponse;
import com.mekong.workshop.dto.JobCardListResponse;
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
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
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
    private WarrantyPolicySummaryService warrantyPolicySummaryService;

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

    @org.springframework.beans.factory.annotation.Autowired
    public void setWarrantyPolicySummaryService(WarrantyPolicySummaryService service) {
        this.warrantyPolicySummaryService = service;
    }

    public JobCardResponse toResponse(JobCard jobCard) {
        return toResponses(List.of(jobCard)).get(0);
    }

    public List<JobCardResponse> toResponses(List<JobCard> jobCards) {
        if (jobCards == null || jobCards.isEmpty()) {
            return List.of();
        }
        List<UUID> jobCardIds = jobCards.stream().map(JobCard::getId).toList();
        Map<UUID, List<JobTask>> tasksByCardId = jobTaskRepository.findByJobCardIdIn(jobCardIds).stream()
                .collect(Collectors.groupingBy(JobTask::getJobCardId));
        Set<Short> bayIds = tasksByCardId.values().stream().flatMap(List::stream)
                .map(JobTask::getBayId).filter(java.util.Objects::nonNull)
                .collect(Collectors.toCollection(LinkedHashSet::new));
        jobCards.stream().map(JobCard::getPrimaryBayId)
                .filter(java.util.Objects::nonNull).forEach(bayIds::add);
        Map<Short, com.mekong.workshop.entity.ServiceBay> baysById =
                serviceBayRepository.findAllById(bayIds).stream()
                        .collect(Collectors.toMap(com.mekong.workshop.entity.ServiceBay::getId, Function.identity()));
        LinkedHashSet<UUID> personnelIds = jobCards.stream().map(JobCard::getServiceAdvisorId)
                .filter(java.util.Objects::nonNull)
                .collect(Collectors.toCollection(LinkedHashSet::new));
        tasksByCardId.values().stream().flatMap(List::stream).map(JobTask::getTechnicianId)
                .filter(java.util.Objects::nonNull).forEach(personnelIds::add);
        Map<UUID, WorkshopPersonnel> personnelById = personnelRepository.findAllById(personnelIds).stream()
                .collect(Collectors.toMap(WorkshopPersonnel::getId, Function.identity()));
        Map<UUID, List<com.mekong.workshop.entity.JobCardStatusHistory>> historyByCardId =
                statusHistoryRepository.findByJobCardIdInOrderByChangedAtAscIdAsc(jobCardIds).stream()
                        .collect(Collectors.groupingBy(
                                com.mekong.workshop.entity.JobCardStatusHistory::getJobCardId));
        Map<UUID, List<ServiceQuotation>> quotationsByCardId =
                quotationRepository.findByJobCardIdIn(jobCardIds).stream()
                        .collect(Collectors.groupingBy(ServiceQuotation::getJobCardId));
        Map<UUID, List<JobCardIntakePhoto>> photosByCardId =
                intakePhotoRepository.findByJobCardIdInOrderByCreatedAtAsc(jobCardIds).stream()
                        .collect(Collectors.groupingBy(JobCardIntakePhoto::getJobCardId));
        Map<String, com.mekong.workshop.dto.WarrantyPolicyResponseDTO> policiesByVin =
                warrantyPolicySummaryService == null ? Map.of()
                        : warrantyPolicySummaryService.forVins(jobCards.stream().map(JobCard::getVin).toList());

        return jobCards.stream().map(jobCard -> {
            List<JobTask> tasks = tasksByCardId.getOrDefault(jobCard.getId(), List.of()).stream()
                    .sorted(Comparator.comparing(JobTask::getTaskName)
                            .thenComparing(JobTask::getId, Comparator.nullsLast(Comparator.naturalOrder())))
                    .toList();
            Short bayId = jobCard.getPrimaryBayId() != null
                    ? jobCard.getPrimaryBayId()
                    : tasks.stream()
                            .filter(task -> task.getStatus() != null && ACTIVE_TASK_STATUSES.contains(task.getStatus()))
                            .map(JobTask::getBayId).filter(java.util.Objects::nonNull).findFirst()
                            .orElseGet(() -> tasks.stream().map(JobTask::getBayId)
                                    .filter(java.util.Objects::nonNull).findFirst().orElse(null));
            String bayNumber = bayId == null || !baysById.containsKey(bayId)
                    ? null : baysById.get(bayId).getBayNumber();
            WorkshopPersonnel advisor = personnelById.get(jobCard.getServiceAdvisorId());
            List<String> technicianNames = tasks.stream().map(JobTask::getTechnicianId)
                    .filter(java.util.Objects::nonNull).map(personnelById::get)
                    .filter(java.util.Objects::nonNull).map(WorkshopPersonnel::getFullName).distinct().toList();
            List<JobCardStatusHistoryDTO> statusHistory =
                    historyByCardId.getOrDefault(jobCard.getId(), List.of()).stream()
                            .map(history -> new JobCardStatusHistoryDTO(
                                    history.getStatus(), toVietnamOffset(history.getChangedAt()),
                                    history.getChangedBy()))
                            .toList();
            UUID currentQuotationId = quotationsByCardId.getOrDefault(jobCard.getId(), List.of()).stream()
                    .filter(ServiceQuotation::isCurrent).map(ServiceQuotation::getId).findFirst().orElse(null);
            List<String> intakePhotoUrls = photosByCardId.getOrDefault(jobCard.getId(), List.of()).stream()
                    .map(photo -> minioStorageService.publicUrlForObject(photo.getObjectKey())).toList();
            return new JobCardResponse(
                    jobCard.getId(), jobCard.getJobCardNumber(), jobCard.getReceptionId(),
                    jobCard.getVehicleVariantId(), jobCard.getVin(), jobCard.getCustomerId(),
                    jobCard.getServiceAdvisorId(), jobCard.getForemanId(), jobCard.getIntakeOdometer(),
                    jobCard.getFuelLevel(), jobCard.getIntakeImages(), jobCard.getInitialSymptoms(),
                    jobCard.getServiceType(), jobCard.getStatus(), toVietnamOffset(jobCard.getStartTime()),
                    toVietnamOffset(jobCard.getEndTime()), toVietnamOffset(jobCard.getCreatedAt()),
                    toVietnamOffset(jobCard.getPromisedAt()), bayNumber,
                    advisor == null ? null : advisor.getFullName(), technicianNames, statusHistory,
                    jobCard.getCancelledReason(), advisor == null ? null : advisor.getPhone(),
                    currentQuotationId, intakePhotoUrls, jobCard.getPrimaryBayId(),
                    jobCard.getLeadTechnicianId(), jobCard.getHelperTechnicianId(),
                    toVietnamOffset(jobCard.getHandedOffAt()), jobCard.getHandedOffBy(),
                    jobCard.getResolution(), jobCard.getInspectionPackageCode(),
                    jobCard.getInspectionFeeQuoted(), jobCard.getInspectionFeePayable(),
                    toVietnamOffset(jobCard.getInspectionFeeCollectedAt()), jobCard.getBillingMode(),
                    jobCard.getRecallCampaignId(), jobCard.getRecallCampaignVinId(),
                    jobCard.getWarrantyClaimId(), jobCard.getVin() == null
                            ? null : policiesByVin.get(jobCard.getVin()));
        }).toList();
    }

    public Page<JobCardListResponse> toListResponses(Page<JobCard> jobCards) {
        List<JobCard> cards = jobCards.getContent();
        if (cards.isEmpty()) {
            return new PageImpl<>(List.of(), jobCards.getPageable(), jobCards.getTotalElements());
        }

        List<UUID> cardIds = cards.stream().map(JobCard::getId).toList();
        Map<UUID, List<JobTask>> tasksByCardId = jobTaskRepository.findByJobCardIdIn(cardIds).stream()
                .collect(Collectors.groupingBy(JobTask::getJobCardId));
        Set<Short> bayIds = cards.stream().map(JobCard::getPrimaryBayId)
                .filter(java.util.Objects::nonNull)
                .collect(Collectors.toCollection(LinkedHashSet::new));
        tasksByCardId.values().stream().flatMap(List::stream)
                .map(JobTask::getBayId).filter(java.util.Objects::nonNull).forEach(bayIds::add);
        Map<Short, com.mekong.workshop.entity.ServiceBay> baysById =
                serviceBayRepository.findAllById(bayIds).stream()
                        .collect(Collectors.toMap(com.mekong.workshop.entity.ServiceBay::getId, Function.identity()));

        LinkedHashSet<UUID> personnelIds = cards.stream()
                .flatMap(card -> java.util.stream.Stream.of(
                        card.getServiceAdvisorId(), card.getLeadTechnicianId(), card.getHelperTechnicianId()))
                .filter(java.util.Objects::nonNull)
                .collect(Collectors.toCollection(LinkedHashSet::new));
        tasksByCardId.values().stream().flatMap(List::stream).map(JobTask::getTechnicianId)
                .filter(java.util.Objects::nonNull).forEach(personnelIds::add);
        Map<UUID, WorkshopPersonnel> personnelById = personnelRepository.findAllById(personnelIds).stream()
                .collect(Collectors.toMap(WorkshopPersonnel::getId, Function.identity()));
        Map<String, com.mekong.workshop.dto.WarrantyPolicyResponseDTO> policiesByVin =
                warrantyPolicySummaryService == null ? Map.of()
                        : warrantyPolicySummaryService.forVins(cards.stream().map(JobCard::getVin).toList());

        List<JobCardListResponse> responses = cards.stream().map(card -> {
            List<JobTask> tasks = tasksByCardId.getOrDefault(card.getId(), List.of());
            Short bayId = card.getPrimaryBayId() != null
                    ? card.getPrimaryBayId()
                    : tasks.stream()
                            .filter(task -> task.getStatus() != null && ACTIVE_TASK_STATUSES.contains(task.getStatus()))
                            .map(JobTask::getBayId).filter(java.util.Objects::nonNull).findFirst()
                            .orElseGet(() -> tasks.stream().map(JobTask::getBayId)
                                    .filter(java.util.Objects::nonNull).findFirst().orElse(null));
            String bayNumber = bayId == null || !baysById.containsKey(bayId)
                    ? null : baysById.get(bayId).getBayNumber();
            WorkshopPersonnel advisor = personnelById.get(card.getServiceAdvisorId());
            LinkedHashSet<UUID> technicianIds = tasks.stream().map(JobTask::getTechnicianId)
                    .filter(java.util.Objects::nonNull)
                    .collect(Collectors.toCollection(LinkedHashSet::new));
            if (card.getLeadTechnicianId() != null) {
                technicianIds.add(card.getLeadTechnicianId());
            }
            if (card.getHelperTechnicianId() != null) {
                technicianIds.add(card.getHelperTechnicianId());
            }
            List<String> technicianNames = technicianIds.stream().map(personnelById::get)
                    .filter(java.util.Objects::nonNull).map(WorkshopPersonnel::getFullName).distinct().toList();
            return new JobCardListResponse(
                    card.getId(), card.getJobCardNumber(), card.getReceptionId(),
                    card.getVehicleVariantId(), card.getVin(), card.getCustomerId(),
                    card.getServiceAdvisorId(), card.getForemanId(), card.getIntakeOdometer(),
                    card.getFuelLevel(), card.getInitialSymptoms(), card.getServiceType(),
                    card.getStatus(), toVietnamOffset(card.getStartTime()), toVietnamOffset(card.getEndTime()),
                    toVietnamOffset(card.getCreatedAt()), toVietnamOffset(card.getPromisedAt()),
                    bayNumber, advisor == null ? null : advisor.getFullName(), technicianNames,
                    card.getCancelledReason(), advisor == null ? null : advisor.getPhone(),
                    card.getPrimaryBayId(), card.getLeadTechnicianId(), card.getHelperTechnicianId(),
                    toVietnamOffset(card.getHandedOffAt()), card.getHandedOffBy(), card.getResolution(),
                    card.getInspectionPackageCode(), card.getInspectionFeeQuoted(), card.getInspectionFeePayable(),
                    toVietnamOffset(card.getInspectionFeeCollectedAt()), card.getBillingMode(),
                    card.getRecallCampaignId(), card.getRecallCampaignVinId(), card.getWarrantyClaimId(),
                    card.getVin() == null ? null : policiesByVin.get(card.getVin()));
        }).toList();
        return new PageImpl<>(responses, jobCards.getPageable(), jobCards.getTotalElements());
    }

    private static OffsetDateTime toVietnamOffset(LocalDateTime dateTime) {
        return dateTime == null ? null : dateTime.atOffset(VIETNAM_OFFSET);
    }
}