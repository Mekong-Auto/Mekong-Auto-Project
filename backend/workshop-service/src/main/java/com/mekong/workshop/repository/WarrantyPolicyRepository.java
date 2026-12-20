package com.mekong.workshop.repository;

import com.mekong.workshop.entity.WarrantyPolicy;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface WarrantyPolicyRepository extends JpaRepository<WarrantyPolicy, String> {
    List<WarrantyPolicy> findByActiveTrueOrderByModelCodeAsc();

    Optional<WarrantyPolicy> findByModelCodeIgnoreCaseAndActiveTrue(String modelCode);

    Optional<WarrantyPolicy> findByModelCodeIgnoreCase(String modelCode);
}
