package com.mekong.workshop.service;

import com.mekong.workshop.entity.WarrantyClaim;
import com.mekong.workshop.repository.WarrantyClaimRepository;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.dto.WarrantyClaimResponseDTO;
import com.mekong.workshop.exception.BusinessException;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;

@Service
public class WarrantyClaimService {

    private final WarrantyClaimRepository warrantyClaimRepository;
    private final CustomerVehicleRepository customerVehicleRepository;

    public WarrantyClaimService(WarrantyClaimRepository warrantyClaimRepository,
                                CustomerVehicleRepository customerVehicleRepository) {
        this.warrantyClaimRepository = warrantyClaimRepository;
        this.customerVehicleRepository = customerVehicleRepository;
    }

    public WarrantyClaim create(WarrantyClaim claim) {
        return create(claim, null);
    }

    public WarrantyClaim create(WarrantyClaim claim, UUID customerId) {
        claim.setId(null);
        if (claim.getVin() == null
                || !claim.getVin().trim().toUpperCase(java.util.Locale.ROOT).matches("[A-HJ-NPR-Z0-9]{17}")) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "INVALID_VIN_FORMAT",
                    "VIN phải gồm đúng 17 ký tự hợp lệ.");
        }
        claim.setVin(claim.getVin().trim().toUpperCase(java.util.Locale.ROOT));
        CustomerVehicle vehicle = customerVehicleRepository.findById(claim.getVin())
                .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND, "VEHICLE_NOT_FOUND",
                        "Không tìm thấy xe trong dữ liệu xưởng."));
        if (customerId != null && !customerId.equals(vehicle.getCustomerId())) {
            throw new BusinessException(HttpStatus.NOT_FOUND, "VEHICLE_NOT_FOUND",
                    "Không tìm thấy xe này trong tài khoản của bạn.");
        }
        validateWarranty(vehicle, claim);
        if (customerId != null) {
            claim.setStatus("SUBMITTED");
            claim.setClaimDate(LocalDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh")));
        }
        if (claim.getStatus() == null || claim.getStatus().isBlank()) {
            claim.setStatus("SUBMITTED");
        }
        if (claim.getClaimDate() == null) {
            claim.setClaimDate(LocalDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh")));
        }
        return warrantyClaimRepository.save(claim);
    }

    private void validateWarranty(CustomerVehicle vehicle, WarrantyClaim claim) {
        if (vehicle.getWarrantyEndDate() == null
                || vehicle.getWarrantyEndDate().isBefore(java.time.LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")))) {
            throw new BusinessException(HttpStatus.UNPROCESSABLE_ENTITY, "WARRANTY_EXPIRED",
                    "Thời hạn bảo hành của xe đã hết.");
        }
        if (vehicle.getWarrantyKmLimit() != null && vehicle.getCurrentMileage() == null) {
            throw new BusinessException(HttpStatus.UNPROCESSABLE_ENTITY, "CURRENT_MILEAGE_REQUIRED",
                    "Cần có số km hiện tại để xác nhận điều kiện bảo hành.");
        }
        if (vehicle.getWarrantyKmLimit() != null
                && vehicle.getCurrentMileage() > vehicle.getWarrantyKmLimit()) {
            throw new BusinessException(HttpStatus.UNPROCESSABLE_ENTITY, "WARRANTY_KM_EXCEEDED",
                    "Số km hiện tại đã vượt quá giới hạn bảo hành.");
        }
        if (claim.getEvidenceImages() == null || claim.getEvidenceImages().isBlank()) {
            claim.setEvidenceImages("[]");
        }
    }

    public List<WarrantyClaim> getAll() {
        return warrantyClaimRepository.findAll();
    }

    public List<WarrantyClaim> getByVin(String vin) {
        return warrantyClaimRepository.findByVin(vin);
    }

    public List<WarrantyClaim> getVisibleClaims(String vin, UUID customerId) {
        if (customerId == null) {
            return vin == null || vin.isBlank()
                    ? warrantyClaimRepository.findAll()
                    : warrantyClaimRepository.findByVin(vin.trim().toUpperCase(java.util.Locale.ROOT));
        }
        if (vin != null && !vin.isBlank()) {
            String normalizedVin = vin.trim().toUpperCase(java.util.Locale.ROOT);
            CustomerVehicle vehicle = customerVehicleRepository.findById(normalizedVin)
                    .filter(candidate -> customerId.equals(candidate.getCustomerId()))
                    .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND, "VEHICLE_NOT_FOUND",
                            "Không tìm thấy xe này trong tài khoản của bạn."));
            return warrantyClaimRepository.findByVin(vehicle.getVin());
        }
        List<String> ownedVins = customerVehicleRepository.findByCustomerId(customerId).stream()
                .map(CustomerVehicle::getVin)
                .toList();
        return ownedVins.isEmpty() ? List.of() : warrantyClaimRepository.findByVinIn(ownedVins);
    }

    public List<WarrantyClaimResponseDTO> getVisibleClaimResponses(String vin, UUID customerId) {
        List<WarrantyClaim> claims = getVisibleClaims(vin, customerId);
        if (claims.isEmpty()) {
            return List.of();
        }
        Map<String, CustomerVehicle> vehiclesByVin = customerVehicleRepository.findByVinIn(
                        claims.stream().map(WarrantyClaim::getVin).distinct().toList())
                .stream().collect(java.util.stream.Collectors.toMap(CustomerVehicle::getVin, vehicle -> vehicle));
        return claims.stream().map(claim -> {
            CustomerVehicle vehicle = vehiclesByVin.get(claim.getVin());
            String vehicleModel = vehicle == null ? null : vehicle.getBrand() + " " + vehicle.getModel();
            return new WarrantyClaimResponseDTO(
                    claim.getId(),
                    claim.getVin(),
                    claim.getCustomerName() != null ? claim.getCustomerName()
                            : vehicle == null ? null : vehicle.getCustomerName(),
                    claim.getIssueDescription(),
                    claim.getStatus(),
                    claim.getClaimDate(),
                    claim.getEvidenceImages(),
                    null,
                    null,
                    null,
                    claim.getJobCardId(),
                    vehicle == null ? null : vehicle.getCustomerPhone(),
                    vehicle == null ? null : vehicle.getLicensePlate(),
                    vehicleModel,
                    vehicle == null ? null : vehicle.getDeliveredAt());
        }).toList();
    }

    public WarrantyClaim updateStatus(Long id, String status) {
        WarrantyClaim claim = warrantyClaimRepository.findById(id)
                .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND, "WARRANTY_CLAIM_NOT_FOUND",
                        "Không tìm thấy hồ sơ bảo hành."));
        claim.setStatus(status);
        return warrantyClaimRepository.save(claim);
    }
}
