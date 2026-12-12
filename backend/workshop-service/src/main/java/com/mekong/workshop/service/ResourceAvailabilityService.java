package com.mekong.workshop.service;

import com.mekong.workshop.dto.ServiceBayAvailabilityDTO;
import com.mekong.workshop.dto.TechnicianAvailabilityDTO;
import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.entity.ServiceBay;
import com.mekong.workshop.entity.WorkshopPersonnel;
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

    private final ServiceBayRepository serviceBayRepository;
    private final WorkshopPersonnelRepository personnelRepository;
    private final JobTaskRepository jobTaskRepository;

    public ResourceAvailabilityService(ServiceBayRepository serviceBayRepository,
                                       WorkshopPersonnelRepository personnelRepository,
                                       JobTaskRepository jobTaskRepository) {
        this.serviceBayRepository = serviceBayRepository;
        this.personnelRepository = personnelRepository;
        this.jobTaskRepository = jobTaskRepository;
    }

    public List<ServiceBayAvailabilityDTO> getServiceBays(UUID excludeJobCardId) {
        Set<Short> busyBayIds = new HashSet<>();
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
                        busyTechnicianIds.contains(personnel.getId()) ? "BUSY" : "AVAILABLE"))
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

    private String availabilityStatus(boolean active, boolean busy) {
        if (!active) {
            return "INACTIVE";
        }
        return busy ? "BUSY" : "AVAILABLE";
    }
}
