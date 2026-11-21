package com.mekong.workshop.service;

import com.mekong.workshop.dto.VehicleProfileDTO;
import com.mekong.workshop.dto.VehicleServiceHistoryDTO;
import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.ServiceQuotation;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.ServiceQuotationRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.Comparator;
import java.util.List;
import java.util.UUID;

@Service
public class VehicleService {

    private static final List<String> SERVICE_HISTORY_STATUSES = List.of("COMPLETED", "CLOSED");

    private final CustomerVehicleRepository customerVehicleRepository;
    private final JobCardRepository jobCardRepository;
    private final ServiceQuotationRepository quotationRepository;
    private final JobTaskRepository jobTaskRepository;

    public VehicleService(CustomerVehicleRepository customerVehicleRepository,
                          JobCardRepository jobCardRepository,
                          ServiceQuotationRepository quotationRepository,
                          JobTaskRepository jobTaskRepository) {
        this.customerVehicleRepository = customerVehicleRepository;
        this.jobCardRepository = jobCardRepository;
        this.quotationRepository = quotationRepository;
        this.jobTaskRepository = jobTaskRepository;
    }

    public VehicleProfileDTO getVehicle(String vin, UUID customerId) {
        CustomerVehicle vehicle = findOwnedVehicle(vin, customerId);
        return new VehicleProfileDTO(
                vehicle.getVin(),
                vehicle.getBrand(),
                vehicle.getModel(),
                vehicle.getVariant(),
                vehicle.getLicensePlate(),
                vehicle.getProductionYear(),
                vehicle.getColor(),
                vehicle.getCurrentMileage(),
                vehicle.getWarrantyEndDate(),
                vehicle.getWarrantyKmLimit(),
                vehicle.getDeliveredAt(),
                vehicle.getModelCode(),
                vehicle.getCurrentMileage() == null ? null : vehicle.getCurrentMileage() + 5000);
    }

    public List<VehicleProfileDTO> getMine(UUID customerId) {
        if (customerId == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Vehicle not found");
        }
        return customerVehicleRepository.findByCustomerId(customerId).stream()
                .map(vehicle -> getVehicle(vehicle.getVin(), customerId)).toList();
    }

    @Transactional
    public CustomerVehicle create(CustomerVehicle vehicle) {
        if (vehicle == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Vehicle payload is required");
        }
        String vin = vehicle.getVin() == null ? "" : vehicle.getVin().trim().toUpperCase(java.util.Locale.ROOT);
        if (!vin.matches("[A-HJ-NPR-Z0-9]{17}")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "VIN must be a valid 17-character VIN");
        }
        if (customerVehicleRepository.existsById(vin)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Vehicle VIN already exists");
        }
        vehicle.setVin(vin);
        if (vehicle.getCustomerId() == null) {
            vehicle.setCustomerId(UUID.fromString("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"));
        }
        if (vehicle.getBrand() == null || vehicle.getBrand().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Brand is required");
        }
        if (vehicle.getModel() == null || vehicle.getModel().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Model is required");
        }
        if (vehicle.getProductionYear() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Production year is required");
        }
        if (vehicle.getCurrentMileage() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Current mileage is required");
        }
        if (vehicle.getLicensePlate() == null || vehicle.getLicensePlate().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "License plate is required");
        }
        return customerVehicleRepository.save(vehicle);
    }

    public List<VehicleServiceHistoryDTO> getServiceHistory(String vin, UUID customerId) {
        CustomerVehicle vehicle = findOwnedVehicle(vin, customerId);
        List<JobCard> completedCards = jobCardRepository.findByVinAndStatusIn(
                vehicle.getVin(), SERVICE_HISTORY_STATUSES);
        if (completedCards.isEmpty()) {
            return List.of();
        }

        List<UUID> jobCardIds = completedCards.stream().map(JobCard::getId).toList();
        List<ServiceQuotation> approvedQuotations =
                quotationRepository.findByJobCardIdInAndStatus(jobCardIds, "APPROVED");

        return completedCards.stream()
                .map(jobCard -> toHistoryItem(jobCard, approvedQuotations))
                .filter(item -> item != null)
                .sorted(Comparator.comparing(
                        VehicleServiceHistoryDTO::completedAt,
                        Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();
    }

    private VehicleServiceHistoryDTO toHistoryItem(
            JobCard jobCard, List<ServiceQuotation> approvedQuotations) {
        ServiceQuotation approvedQuotation = approvedQuotations.stream()
                .filter(quotation -> jobCard.getId().equals(quotation.getJobCardId()))
                .max(Comparator.comparing(
                        ServiceQuotation::getCustomerApprovedAt,
                        Comparator.nullsFirst(Comparator.naturalOrder())))
                .orElse(null);
        if (approvedQuotation == null) {
            return null;
        }

        List<String> services = jobTaskRepository.findByJobCardId(jobCard.getId()).stream()
                .map(task -> task.getTaskName())
                .filter(taskName -> taskName != null && !taskName.isBlank())
                .toList();
        return new VehicleServiceHistoryDTO(
                jobCard.getId(),
                jobCard.getJobCardNumber(),
                jobCard.getStatus(),
                jobCard.getEndTime() == null ? null : jobCard.getEndTime()
                        .atZone(java.time.ZoneId.of("Asia/Ho_Chi_Minh")).toOffsetDateTime(),
                approvedQuotation.getGrandTotal(),
                services,
                jobCard.getIntakeOdometer(),
                jobCard.getServiceType(),
                "Mekong Auto Workshop");
    }

    private CustomerVehicle findOwnedVehicle(String vin, UUID customerId) {
        String normalizedVin = vin == null ? "" : vin.trim().toUpperCase(java.util.Locale.ROOT);
        if (!normalizedVin.matches("[A-HJ-NPR-Z0-9]{17}")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "VIN must be a valid 17-character VIN");
        }
        CustomerVehicle vehicle = customerVehicleRepository.findById(normalizedVin)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Vehicle not found"));
        if (customerId != null && !customerId.equals(vehicle.getCustomerId())) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Vehicle not found");
        }
        return vehicle;
    }
}
