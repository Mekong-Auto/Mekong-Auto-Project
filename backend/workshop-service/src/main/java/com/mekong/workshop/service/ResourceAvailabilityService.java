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
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

@Service
public class ResourceAvailabilityService {

    private static final Set<String> OCCUPYING_STATUSES =
            Set.of("DISPATCHED", "IN_PROGRESS", "PAUSED");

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

    public List<ServiceBayAvailabilityDTO> getServiceBays() {
        Set<Short> busyBayIds = new HashSet<>();
        for (JobTask task : occupyingTasks()) {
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

    public List<TechnicianAvailabilityDTO> getTechnicians() {
        Set<UUID> busyTechnicianIds = new HashSet<>();
        for (JobTask task : occupyingTasks()) {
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

    private List<JobTask> occupyingTasks() {
        return jobTaskRepository.findAll().stream()
                .filter(task -> task.getStatus() != null
                        && OCCUPYING_STATUSES.contains(task.getStatus().toUpperCase(Locale.ROOT)))
                .toList();
    }

    private String availabilityStatus(boolean active, boolean busy) {
        if (!active) {
            return "INACTIVE";
        }
        return busy ? "BUSY" : "AVAILABLE";
    }
}
