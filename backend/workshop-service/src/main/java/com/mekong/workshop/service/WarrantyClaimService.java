package com.mekong.workshop.service;

import com.mekong.workshop.entity.WarrantyClaim;
import com.mekong.workshop.repository.WarrantyClaimRepository;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;

@Service
public class WarrantyClaimService {

    private final WarrantyClaimRepository warrantyClaimRepository;

    public WarrantyClaimService(WarrantyClaimRepository warrantyClaimRepository) {
        this.warrantyClaimRepository = warrantyClaimRepository;
    }

    public WarrantyClaim create(WarrantyClaim claim) {
        if (claim.getStatus() == null || claim.getStatus().isBlank()) {
            claim.setStatus("SUBMITTED");
        }
        if (claim.getClaimDate() == null) {
            claim.setClaimDate(LocalDateTime.now());
        }
        return warrantyClaimRepository.save(claim);
    }

    public List<WarrantyClaim> getAll() {
        return warrantyClaimRepository.findAll();
    }

    public List<WarrantyClaim> getByVin(String vin) {
        return warrantyClaimRepository.findByVin(vin);
    }

    public WarrantyClaim updateStatus(Long id, String status) {
        WarrantyClaim claim = warrantyClaimRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Warranty claim not found"));
        claim.setStatus(status);
        return warrantyClaimRepository.save(claim);
    }
}
