package com.mekong.workshop.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.dto.JobCardResponse;
import com.mekong.workshop.dto.JobCardListResponse;
import com.mekong.workshop.dto.JobCardChangeLogDTO;
import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.entity.JobCardChangeLog;
import com.mekong.workshop.dto.JobCardStatusHistoryDTO;
import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.JobCardIntakePhoto;
import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.entity.ServiceQuotation;
import com.mekong.workshop.entity.WorkshopPersonnel;
import com.mekong.workshop.repository.JobCardIntakePhotoRepository;
import com.mekong.workshop.repository.JobCardStatusHistoryRepository;
import com.mekong.workshop.repository.CustomerVehicleRepository;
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
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class JobCardResponseMapper {

    private static final List<String> ACTIVE_TASK_STATUSES = List.of("DISPATCHED", "IN_PROGRESS", "PAUSED");
    private static final ZoneOffset VIETNAM_OFFSET = ZoneOffset.ofHours(7);

    private final JobTaskRepository jobTaskRepository;
    private final CustomerVehicleRepository customerVehicleRepository;
    private final ServiceBayRepository serviceBayRepository;
    private final WorkshopPersonnelRepository personnelRepository;
    private final JobCardStatusHistoryRepository statusHistoryRepository;
    private final ServiceQuotationRepository quotationRepository;
    private final JobCardIntakePhotoRepository intakePhotoRepository;
    private final MinioStorageService minioStorageService;
    private final ObjectMapper objectMapper;
    private WarrantyPolicySummaryService warrantyPolicySummaryService;

    public JobCardResponseMapper(JobTaskRepository jobTaskRepository,
                                 CustomerVehicleRepository customerVehicleRepository,
                                 ServiceBayRepository serviceBayRepository,
                                 WorkshopPersonnelRepository personnelRepository,
                                 JobCardStatusHistoryRepository statusHistoryRepository,
                                 ServiceQuotationRepository quotationRepository,
                                 JobCardIntakePhotoRepository intakePhotoRepository,
                                 MinioStorageService minioStorageService,
                                 ObjectMapper objectMapper) {
        this.jobTaskRepository = jobTaskRepository;
        this.customerVehicleRepository = customerVehicleRepository;
        this.serviceBayRepository = serviceBayRepository;
        this.personnelRepository = personnelRepository;
        this.statusHistoryRepository = statusHistoryRepository;
        this.quotationRepository = quotationRepository;
        this.intakePhotoRepository = intakePhotoRepository;
        this.minioStorageService = minioStorageService;
        this.objectMapper = objectMapper;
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
                    readInspectionSystemCodes(jobCard.getInspectionSystemCodes()),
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
        List<String> vins = cards.stream().map(JobCard::getVin)
                .filter(Objects::nonNull).distinct().toList();
        Map<String, CustomerVehicle> vehiclesByVin = vins.isEmpty() ? Map.of()
                : customerVehicleRepository.findByVinIn(vins).stream()
                        .collect(Collectors.toMap(CustomerVehicle::getVin, Function.identity()));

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
            CustomerVehicle vehicle = vehiclesByVin.get(card.getVin());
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
                    vehicle == null ? null : vehicle.getCustomerName(),
                    vehicle == null ? null : vehicle.getCustomerPhone(),
                    vehicle == null ? null : vehicle.getBrand() + " " + vehicle.getModel(),
                    vehicle == null ? null : vehicle.getLicensePlate(),
                    card.getServiceAdvisorId(), card.getForemanId(), card.getIntakeOdometer(),
                    card.getFuelLevel(), card.getInitialSymptoms(), card.getServiceType(),
                    card.getStatus(), toVietnamOffset(card.getStartTime()), toVietnamOffset(card.getEndTime()),
                    toVietnamOffset(card.getCreatedAt()), toVietnamOffset(card.getPromisedAt()),
                    bayNumber, advisor == null ? null : advisor.getFullName(), technicianNames,
                    card.getCancelledReason(), advisor == null ? null : advisor.getPhone(),
                    card.getPrimaryBayId(), card.getLeadTechnicianId(), card.getHelperTechnicianId(),
                    toVietnamOffset(card.getHandedOffAt()), card.getHandedOffBy(), card.getResolution(),
                    card.getInspectionPackageCode(), readInspectionSystemCodes(card.getInspectionSystemCodes()),
                    card.getInspectionFeeQuoted(), card.getInspectionFeePayable(),
                    toVietnamOffset(card.getInspectionFeeCollectedAt()), card.getBillingMode(),
                    card.getRecallCampaignId(), card.getRecallCampaignVinId(), card.getWarrantyClaimId(),
                    card.getVin() == null ? null : policiesByVin.get(card.getVin()));
        }).toList();
        return new PageImpl<>(responses, jobCards.getPageable(), jobCards.getTotalElements());
    }

    private List<String> readInspectionSystemCodes(String json) {
        if (json == null || json.isBlank()) {
            return List.of();
        }
        try {
            List<String> codes = objectMapper.readValue(json, new TypeReference<>() { });
            return codes == null ? List.of() : codes;
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("Stored inspection system codes are invalid JSON", exception);
        }
    }

    public List<JobCardChangeLogDTO> toChangeLogResponses(List<JobCardChangeLog> changeLogs) {
        if (changeLogs == null || changeLogs.isEmpty()) {
            return List.of();
        }

        List<UUID> taskIds = changeLogs.stream().map(JobCardChangeLog::getJobTaskId)
                .filter(Objects::nonNull).distinct().toList();
        Map<UUID, JobTask> tasksById = taskIds.isEmpty() ? Map.of()
                : jobTaskRepository.findAllById(taskIds).stream()
                        .collect(Collectors.toMap(JobTask::getId, Function.identity()));

        List<String> actorIdentifiers = changeLogs.stream().map(JobCardChangeLog::getChangedBy)
                .filter(Objects::nonNull).map(String::trim).filter(value -> !value.isEmpty())
                .distinct().toList();
        List<UUID> actorIds = actorIdentifiers.stream().map(this::parseUuid).filter(Objects::nonNull)
                .distinct().toList();
        List<String> usernames = actorIdentifiers.stream()
                .filter(value -> parseUuid(value) == null)
                .filter(value -> !isSystemActor(value))
                .distinct().toList();
        List<WorkshopPersonnel> personnel = actorIds.isEmpty() ? List.of()
                : personnelRepository.findAllById(actorIds);
        if (!usernames.isEmpty()) {
            personnel = new java.util.ArrayList<>(personnel);
            personnel.addAll(personnelRepository.findByLoginUsernameIn(usernames));
        }
        List<WorkshopPersonnel> resolvedPersonnel = personnel;
        Map<String, WorkshopPersonnel> personnelByIdentifier = resolvedPersonnel.stream()
                .flatMap(person -> java.util.stream.Stream.of(
                        Map.entry(person.getId().toString(), person),
                        Map.entry(person.getLoginUsername() == null ? "" : person.getLoginUsername()
                                .toLowerCase(Locale.ROOT), person)))
                .collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue, (first, ignored) -> first));

        List<UUID> customerIds = actorIds.stream()
                .filter(id -> !resolvedPersonnel.stream().anyMatch(person -> id.equals(person.getId())))
                .toList();
        Map<UUID, String> customerNames = customerIds.isEmpty() ? Map.of()
                : customerVehicleRepository.findByCustomerIdIn(customerIds).stream()
                        .filter(vehicle -> vehicle.getCustomerName() != null
                                && !vehicle.getCustomerName().isBlank())
                        .collect(Collectors.toMap(CustomerVehicle::getCustomerId, CustomerVehicle::getCustomerName,
                                (first, ignored) -> first));

        return changeLogs.stream().map(change -> {
            String changedBy = change.getChangedBy();
            UUID actorId = parseUuid(changedBy);
            WorkshopPersonnel person = actorId == null
                    ? personnelByIdentifier.get(changedBy == null ? "" : changedBy.trim().toLowerCase(Locale.ROOT))
                    : personnelByIdentifier.get(actorId.toString());
            String changedByName;
            String changedByRole;
            if (person != null) {
                changedByName = person.getFullName();
                changedByRole = person.getRoleCode();
            } else if (actorId != null && customerNames.containsKey(actorId)) {
                changedByName = customerNames.get(actorId);
                changedByRole = "CUSTOMER";
            } else if (isSystemActor(changedBy)) {
                changedByName = "Hệ thống";
                changedByRole = "SYSTEM";
            } else {
                changedByName = changedBy;
                changedByRole = null;
            }
            JobTask task = change.getJobTaskId() == null ? null : tasksById.get(change.getJobTaskId());
            return new JobCardChangeLogDTO(
                    change.getId(), change.getJobCardId(), change.getJobTaskId(),
                    task == null ? null : task.getTaskName(), change.getActionType(), change.getFieldName(),
                    change.getOldValue(), change.getNewValue(), change.getReason(), changedBy,
                    changedByName, changedByRole, change.getChangedAt());
        }).toList();
    }

    private UUID parseUuid(String value) {
        try {
            return value == null ? null : UUID.fromString(value.trim());
        } catch (IllegalArgumentException exception) {
            return null;
        }
    }

    private boolean isSystemActor(String actor) {
        return actor != null && Set.of("SYSTEM", "system", "POLICY_PREAPPROVED")
                .contains(actor.trim());
    }

    private static OffsetDateTime toVietnamOffset(LocalDateTime dateTime) {
        return dateTime == null ? null : dateTime.atOffset(VIETNAM_OFFSET);
    }
}