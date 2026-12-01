package com.mekong.workshop.service;

import com.mekong.workshop.dto.MaintenanceReminderDTO;
import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.MaintenancePackage;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.MaintenancePackageRepository;
import org.springframework.stereotype.Service;
import java.time.*;
import java.util.*;

@Service
public class MaintenanceReminderService {
    private final CustomerVehicleRepository vehicleRepository;
    private final JobCardRepository jobCardRepository;
    private final MaintenancePackageRepository packageRepository;

    public MaintenanceReminderService(CustomerVehicleRepository vehicleRepository, JobCardRepository jobCardRepository,
                                      MaintenancePackageRepository packageRepository) {
        this.vehicleRepository = vehicleRepository;
        this.jobCardRepository = jobCardRepository;
        this.packageRepository = packageRepository;
    }

    public List<MaintenanceReminderDTO> list(UUID customerId) {
        List<CustomerVehicle> vehicles = customerId == null ? vehicleRepository.findAll()
                : vehicleRepository.findByCustomerId(customerId);
        return vehicles.stream().map(this::calculate).toList();
    }

    private MaintenanceReminderDTO calculate(CustomerVehicle vehicle) {
        List<JobCard> completed = jobCardRepository.findByVinAndStatusIn(
                vehicle.getVin(), List.of("COMPLETED", "CLOSED"));
        JobCard latest = completed.stream().max(Comparator.comparing(
                card -> Optional.ofNullable(card.getEndTime()).orElse(card.getCreatedAt()))).orElse(null);
        int baseMileage = latest == null ? vehicle.getCurrentMileage() : latest.getIntakeOdometer();
        LocalDate baseDate = latest == null
                ? LocalDate.now() : Optional.ofNullable(latest.getEndTime())
                .orElse(latest.getCreatedAt()).toLocalDate();
        int expectedMileage = packageRepository.findByActiveTrueOrderByMileageMilestoneAsc().stream()
                .map(MaintenancePackage::getMileageMilestone)
                .filter(milestone -> milestone > baseMileage)
                .findFirst()
                .orElse(((baseMileage / 5000) + 1) * 5000);
        LocalDate expectedDate = baseDate.plusMonths(6);
        boolean overdue = vehicle.getCurrentMileage() >= expectedMileage || LocalDate.now().isAfter(expectedDate);
        boolean dueSoon = !overdue && (vehicle.getCurrentMileage() >= expectedMileage - 500
                || !LocalDate.now().isBefore(expectedDate.minusDays(30)));
        String status = overdue ? "OVERDUE" : dueSoon ? "DUE_SOON" : "UPCOMING";
        return new MaintenanceReminderDTO(vehicle.getVin(), vehicle.getBrand(), vehicle.getModel(),
                vehicle.getCurrentMileage(), expectedMileage, expectedDate, status,
                vehicle.getCustomerId(), vehicle.getCustomerName(), vehicle.getCustomerPhone(),
                vehicle.getLicensePlate());
    }
}
