package com.mekong.workshop.service;

import com.mekong.workshop.dto.ServiceBayAvailabilityDTO;
import com.mekong.workshop.dto.TechnicianAvailabilityDTO;
import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.entity.ServiceBay;
import com.mekong.workshop.entity.WorkshopPersonnel;
import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.ServiceBayRepository;
import com.mekong.workshop.repository.WorkshopPersonnelRepository;
import org.springframework.stereotype.Service;

import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
public class ResourceAvailabilityService {

    private static final List<String> OCCUPYING_STATUSES = List.of("DISPATCHED", "IN_PROGRESS", "PAUSED");
    private static final List<String> OCCUPYING_JOB_CARD_STATUSES =
            List.of("IN_PROGRESS", "QC_PENDING", "QC_PASSED");
    private static final List<String> OCCUPYING_TECHNICIAN_JOB_CARD_STATUSES =
            List.of("IN_PROGRESS");

    private final JobCardRepository jobCardRepository;
    private final ServiceBayRepository serviceBayRepository;
    private final WorkshopPersonnelRepository personnelRepository;
    private final JobTaskRepository jobTaskRepository;

    public ResourceAvailabilityService(JobCardRepository jobCardRepository,
                                       ServiceBayRepository serviceBayRepository,
                                       WorkshopPersonnelRepository personnelRepository,
                                       JobTaskRepository jobTaskRepository) {
        this.jobCardRepository = jobCardRepository;
        this.serviceBayRepository = serviceBayRepository;
        this.personnelRepository = personnelRepository;
        this.jobTaskRepository = jobTaskRepository;
    }

    public List<ServiceBayAvailabilityDTO> getServiceBays(UUID excludeJobCardId) {
        Set<Short> busyBayIds = new HashSet<>();
        List<JobCard> occupyingCards = occupyingJobCards(excludeJobCardId);
        for (JobCard card : occupyingCards) {
            if (card.getPrimaryBayId() != null) {
                busyBayIds.add(card.getPrimaryBayId());
            }
        }
        for (JobTask task : tasksFor(occupyingCards)) {
            if (task.getBayId() != null) {
                busyBayIds.add(task.getBayId());
            }
        }
        for (JobTask task : occupyingTasks(excludeJobCardId)) {
            if (task.getBayId() != null) {
                busyBayIds.add(task.getBayId());
            }
        }
        return serviceBayRepository.findAll().stream()
                .map(bay -> new ServiceBayAvailabilityDTO(
                        bay.getId(),
                        bay.getBayNumber(),
                        bay.isActive(),
                        availabilityStatus(bay.isActive(), busyBayIds.contains(bay.getId()))))
                .toList();
    }

    public List<ServiceBayAvailabilityDTO> getServiceBays() {
        return getServiceBays(null);
    }

    public List<TechnicianAvailabilityDTO> getTechnicians(UUID excludeJobCardId) {
        Set<UUID> busyTechnicianIds = new HashSet<>();
        List<JobCard> occupyingCards = occupyingTechnicianJobCards(excludeJobCardId);
        for (JobCard card : occupyingCards) {
            if (card.getLeadTechnicianId() != null) {
                busyTechnicianIds.add(card.getLeadTechnicianId());
            }
            if (card.getHelperTechnicianId() != null) {
                busyTechnicianIds.add(card.getHelperTechnicianId());
            }
        }
        for (JobTask task : tasksFor(occupyingCards)) {
            if (task.getTechnicianId() != null && OCCUPYING_STATUSES.contains(task.getStatus())) {
                busyTechnicianIds.add(task.getTechnicianId());
            }
        }
        for (JobTask task : occupyingTasks(excludeJobCardId)) {
            if (task.getTechnicianId() != null) {
                busyTechnicianIds.add(task.getTechnicianId());
            }
        }
        return personnelRepository.findAll().stream()
                .filter(personnel -> "TECHNICIAN".equalsIgnoreCase(personnel.getRoleCode()))
                .map(personnel -> new TechnicianAvailabilityDTO(
                        personnel.getId(),
                        personnel.getFullName(),
                        personnel.getRoleCode(),
                        !personnel.isActive() ? "INACTIVE"
                                : busyTechnicianIds.contains(personnel.getId()) ? "BUSY" : "AVAILABLE"))
                .toList();
    }

    public List<TechnicianAvailabilityDTO> getTechnicians() {
        return getTechnicians(null);
    }

    private List<JobTask> occupyingTasks(UUID excludeJobCardId) {
        return jobTaskRepository.findByStatusIn(OCCUPYING_STATUSES).stream()
                .filter(task -> excludeJobCardId == null || !excludeJobCardId.equals(task.getJobCardId()))
                .toList();
    }

    private List<JobCard> occupyingJobCards(UUID excludeJobCardId) {
        return jobCardRepository.findByStatusIn(OCCUPYING_JOB_CARD_STATUSES).stream()
                .filter(card -> excludeJobCardId == null || !excludeJobCardId.equals(card.getId()))
                .toList();
    }

    private List<JobCard> occupyingTechnicianJobCards(UUID excludeJobCardId) {
        return jobCardRepository.findByStatusIn(OCCUPYING_TECHNICIAN_JOB_CARD_STATUSES).stream()
                .filter(card -> excludeJobCardId == null || !excludeJobCardId.equals(card.getId()))
                .toList();
    }

    private List<JobTask> tasksFor(List<JobCard> cards) {
        if (cards.isEmpty()) {
            return List.of();
        }
        return jobTaskRepository.findByJobCardIdIn(cards.stream().map(JobCard::getId).toList());
    }

    private String availabilityStatus(boolean active, boolean busy) {
        if (!active) {
            return "INACTIVE";
        }
        return busy ? "BUSY" : "AVAILABLE";
    }
}
