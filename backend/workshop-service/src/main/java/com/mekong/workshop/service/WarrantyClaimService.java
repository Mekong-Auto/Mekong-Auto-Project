package com.mekong.workshop.service;

import com.mekong.workshop.entity.WarrantyClaim;
import com.mekong.workshop.repository.WarrantyClaimRepository;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.entity.CustomerVehicle;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;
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
        if (claim.getVin() == null || claim.getVin().length() != 17) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "VIN must contain exactly 17 characters");
        }
        CustomerVehicle vehicle = customerVehicleRepository.findById(claim.getVin())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "VIN not found in workshop customer vehicles"));
        validateWarranty(vehicle, claim);
        if (claim.getStatus() == null || claim.getStatus().isBlank()) {
            claim.setStatus("SUBMITTED");
        }
        if (claim.getClaimDate() == null) {
            claim.setClaimDate(LocalDateTime.now());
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

    public WarrantyClaim updateStatus(Long id, String status) {
        WarrantyClaim claim = warrantyClaimRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Warranty claim not found"));
        claim.setStatus(status);
        return warrantyClaimRepository.save(claim);
    }
}
