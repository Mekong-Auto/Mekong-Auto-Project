package com.mekong.workshop.service;

import com.mekong.workshop.dto.TransferVehicleOwnershipRequest;
import com.mekong.workshop.dto.TransferVehicleOwnershipResponse;
import com.mekong.workshop.dto.VehicleOwnershipHistoryDTO;
import com.mekong.workshop.dto.VehicleProfileDTO;
import com.mekong.workshop.dto.VehicleServiceHistoryDTO;
import com.mekong.workshop.dto.WarrantyPolicyResponseDTO;
import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.entity.ServiceQuotation;
import com.mekong.workshop.entity.VehicleOwnershipHistory;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.ServiceQuotationRepository;
import com.mekong.workshop.repository.MaintenancePackageRepository;
import com.mekong.workshop.repository.VehicleOwnershipHistoryRepository;
import com.mekong.workshop.repository.WarrantyPolicyRepository;
import com.mekong.workshop.entity.WarrantyPolicy;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.util.VehicleModelCodes;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
public class VehicleService {

    private static final List<String> SERVICE_HISTORY_STATUSES = List.of("COMPLETED", "CLOSED");
    private static final ZoneId VIETNAM_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private final CustomerVehicleRepository customerVehicleRepository;
    private final JobCardRepository jobCardRepository;
    private final ServiceQuotationRepository quotationRepository;
    private final JobTaskRepository jobTaskRepository;
    private final MaintenancePackageRepository maintenancePackageRepository;
    private WarrantyPolicyRepository warrantyPolicyRepository;
    private VehicleOwnershipHistoryRepository ownershipHistoryRepository;

    public VehicleService(CustomerVehicleRepository customerVehicleRepository,
                          JobCardRepository jobCardRepository,
                          ServiceQuotationRepository quotationRepository,
                          JobTaskRepository jobTaskRepository,
                          MaintenancePackageRepository maintenancePackageRepository) {
        this.customerVehicleRepository = customerVehicleRepository;
        this.jobCardRepository = jobCardRepository;
        this.quotationRepository = quotationRepository;
        this.jobTaskRepository = jobTaskRepository;
        this.maintenancePackageRepository = maintenancePackageRepository;
    }

    public VehicleProfileDTO getVehicle(String vin, UUID customerId) {
        CustomerVehicle vehicle = findOwnedVehicle(vin, customerId);
        return toVehicleProfile(vehicle);
    }

    private VehicleProfileDTO toVehicleProfile(CustomerVehicle vehicle) {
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
                calculateNextServiceKm(vehicle.getCurrentMileage()),
                vehicle.getCustomerId(),
                vehicle.getCustomerName(),
                vehicle.getCustomerPhone());
    }

    public WarrantyPolicyResponseDTO getWarrantyPolicy(String vin, UUID customerId) {
        CustomerVehicle vehicle = findOwnedVehicle(vin, customerId);
        String normalizedModel = VehicleModelCodes.normalize(vehicle.getModelCode());
        WarrantyPolicy rule = normalizedModel == null || warrantyPolicyRepository == null
                ? null : warrantyPolicyRepository.findByModelCodeIgnoreCaseAndActiveTrue(normalizedModel)
                        .orElse(null);
        return WarrantyPolicySummaryService.summarize(vehicle, rule);
    }

    @org.springframework.beans.factory.annotation.Autowired
    public void setWarrantyPolicyRepository(WarrantyPolicyRepository repository) {
        this.warrantyPolicyRepository = repository;
    }

    @org.springframework.beans.factory.annotation.Autowired
    public void setOwnershipHistoryRepository(VehicleOwnershipHistoryRepository repository) {
        this.ownershipHistoryRepository = repository;
    }

    @Transactional
    public TransferVehicleOwnershipResponse transferOwnership(
            String vin,
            TransferVehicleOwnershipRequest request,
            String transferredBy) {
        String normalizedVin = normalizeAndValidateVin(vin);
        if (request == null || request.newCustomerId() == null) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "NEW_CUSTOMER_ID_REQUIRED",
                    "Thiếu thông tin khách hàng mới (newCustomerId).");
        }
        if (ownershipHistoryRepository == null) {
            throw new IllegalStateException("VehicleOwnershipHistoryRepository is not configured");
        }
        CustomerVehicle vehicle = customerVehicleRepository.findByVinForUpdate(normalizedVin)
                .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND, "VEHICLE_NOT_FOUND",
                        "Không tìm thấy xe trong dữ liệu xưởng."));
        if (request.newCustomerId().equals(vehicle.getCustomerId())) {
            throw new BusinessException(HttpStatus.CONFLICT, "SAME_VEHICLE_OWNER",
                    "Khách hàng mới trùng với chủ sở hữu hiện tại của xe.");
        }

        OffsetDateTime now = OffsetDateTime.now(VIETNAM_ZONE);
        OffsetDateTime transferredAt = request.effectiveAt() != null ? request.effectiveAt() : now;
        String newCustomerName = trimToNull(request.newCustomerName());
        String newCustomerPhone = trimToNull(request.newCustomerPhone());
        String reason = trimToNull(request.reason());
        String evidenceRef = trimToNull(request.evidenceRef());
        String actor = cap(trimToNull(transferredBy) == null ? "system" : trimToNull(transferredBy), 120);

        VehicleOwnershipHistory history = new VehicleOwnershipHistory();
        history.setId(UUID.randomUUID());
        history.setVin(vehicle.getVin());
        history.setFromCustomerId(vehicle.getCustomerId());
        history.setToCustomerId(request.newCustomerId());
        history.setFromCustomerName(vehicle.getCustomerName());
        history.setToCustomerName(newCustomerName);
        history.setToCustomerPhone(newCustomerPhone);
        history.setTransferredAt(transferredAt);
        history.setTransferredBy(actor);
        history.setReason(reason);
        history.setEvidenceRef(evidenceRef);
        history.setCreatedAt(now);
        VehicleOwnershipHistory savedHistory = ownershipHistoryRepository.save(history);

        vehicle.setCustomerId(request.newCustomerId());
        vehicle.setCustomerName(newCustomerName);
        vehicle.setCustomerPhone(newCustomerPhone);
        CustomerVehicle savedVehicle = customerVehicleRepository.save(vehicle);

        return new TransferVehicleOwnershipResponse(
                toVehicleProfile(savedVehicle),
                toHistoryDto(savedHistory));
    }

    public List<VehicleOwnershipHistoryDTO> getOwnershipHistory(String vin) {
        String normalizedVin = normalizeAndValidateVin(vin);
        if (!customerVehicleRepository.existsById(normalizedVin)) {
            throw new BusinessException(HttpStatus.NOT_FOUND, "VEHICLE_NOT_FOUND",
                    "Không tìm thấy xe trong dữ liệu xưởng.");
        }
        if (ownershipHistoryRepository == null) {
            return List.of();
        }
        return ownershipHistoryRepository.findByVinOrderByTransferredAtDescCreatedAtDesc(normalizedVin)
                .stream()
                .map(this::toHistoryDto)
                .toList();
    }

    private VehicleOwnershipHistoryDTO toHistoryDto(VehicleOwnershipHistory history) {
        return new VehicleOwnershipHistoryDTO(
                history.getId(),
                history.getVin(),
                history.getFromCustomerId(),
                history.getToCustomerId(),
                history.getFromCustomerName(),
                history.getToCustomerName(),
                history.getToCustomerPhone(),
                history.getTransferredAt(),
                history.getTransferredBy(),
                history.getReason(),
                history.getEvidenceRef(),
                history.getCreatedAt());
    }

    private String normalizeAndValidateVin(String vin) {
        String normalizedVin = vin == null ? "" : vin.trim().toUpperCase(Locale.ROOT);
        if (!normalizedVin.matches("[A-HJ-NPR-Z0-9]{17}")) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "INVALID_VIN_FORMAT",
                    "VIN phải gồm đúng 17 ký tự hợp lệ.");
        }
        return normalizedVin;
    }

    private String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private String cap(String value, int maxLength) {
        if (value == null || value.length() <= maxLength) {
            return value;
        }
        return value.substring(0, maxLength);
    }

    public List<VehicleProfileDTO> getMine(UUID customerId) {
        if (customerId == null) {
            return List.of();
        }
        return customerVehicleRepository.findByCustomerId(customerId).stream()
                .sorted(Comparator.comparing(
                        CustomerVehicle::getDeliveredAt,
                        Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparing(CustomerVehicle::getVin))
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
            vehicle.setCustomerId(UUID.fromString("11111111-1111-4111-8111-111111111201"));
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
        if (vehicle.getModelCode() != null && !vehicle.getModelCode().isBlank()) {
            vehicle.setModelCode(VehicleModelCodes.normalize(vehicle.getModelCode()));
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
        if (approvedQuotations.isEmpty()) {
            return List.of();
        }
        Map<UUID, List<JobTask>> tasksByJobCardId = jobTaskRepository.findByJobCardIdIn(jobCardIds).stream()
                .collect(Collectors.groupingBy(JobTask::getJobCardId));

        return completedCards.stream()
                .map(jobCard -> toHistoryItem(jobCard, approvedQuotations, tasksByJobCardId))
                .filter(item -> item != null)
                .sorted(Comparator.comparing(
                        VehicleServiceHistoryDTO::completedAt,
                        Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();
    }

    private VehicleServiceHistoryDTO toHistoryItem(
            JobCard jobCard,
            List<ServiceQuotation> approvedQuotations,
            Map<UUID, List<JobTask>> tasksByJobCardId) {
        ServiceQuotation approvedQuotation = approvedQuotations.stream()
                .filter(quotation -> jobCard.getId().equals(quotation.getJobCardId()))
                .max(Comparator.comparing(
                        ServiceQuotation::getCustomerApprovedAt,
                        Comparator.nullsFirst(Comparator.naturalOrder())))
                .orElse(null);
        if (approvedQuotation == null) {
            return null;
        }

        List<String> services = tasksByJobCardId.getOrDefault(jobCard.getId(), List.of()).stream()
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
                .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND, "VEHICLE_NOT_FOUND",
                        "Không tìm thấy xe này trong tài khoản của bạn."));
        if (customerId != null && !customerId.equals(vehicle.getCustomerId())) {
            throw new BusinessException(HttpStatus.NOT_FOUND, "VEHICLE_NOT_FOUND",
                    "Không tìm thấy xe này trong tài khoản của bạn.");
        }
        return vehicle;
    }

    private Integer calculateNextServiceKm(Integer currentMileage) {
        if (currentMileage == null) {
            return null;
        }
        Integer milestone = maintenancePackageRepository.findByActiveTrueOrderByMileageMilestoneAsc().stream()
                .map(com.mekong.workshop.entity.MaintenancePackage::getMileageMilestone)
                .filter(value -> value != null && value > currentMileage)
                .findFirst()
                .orElse(null);
        if (milestone != null) {
            return milestone;
        }
        return ((currentMileage / 5000) + 1) * 5000;
    }
}
