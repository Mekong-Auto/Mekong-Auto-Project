package com.mekong.workshop.service;

import com.mekong.workshop.entity.WarrantyClaim;
import com.mekong.workshop.repository.WarrantyClaimRepository;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.exception.BusinessException;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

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
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "VIN must be a valid 17-character VIN");
        }
        claim.setVin(claim.getVin().trim().toUpperCase(java.util.Locale.ROOT));
        CustomerVehicle vehicle = customerVehicleRepository.findById(claim.getVin())
                .orElseThrow(() -> customerId == null
                        ? new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "VIN not found in workshop customer vehicles")
                        : new BusinessException(HttpStatus.NOT_FOUND, "VEHICLE_NOT_FOUND",
                        "Không tìm thấy xe này trong tài khoản của bạn."));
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
        if (vehicle.getWarrantyEndDate() == null || vehicle.getWarrantyEndDate().isBefore(java.time.LocalDate.now())) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "Warranty period has expired for VIN " + claim.getVin());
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

    public WarrantyClaim updateStatus(Long id, String status) {
        WarrantyClaim claim = warrantyClaimRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Warranty claim not found"));
        claim.setStatus(status);
        return warrantyClaimRepository.save(claim);
    }
}
