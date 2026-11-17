package com.mekong.workshop.repository;

import com.mekong.workshop.entity.WarrantyClaim;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface WarrantyClaimRepository extends JpaRepository<WarrantyClaim, Long> {
    List<WarrantyClaim> findByVin(String vin);

    List<WarrantyClaim> findByVinIn(List<String> vins);
}
