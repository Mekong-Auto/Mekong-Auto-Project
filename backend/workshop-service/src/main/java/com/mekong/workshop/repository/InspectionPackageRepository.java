package com.mekong.workshop.repository;

import com.mekong.workshop.entity.InspectionPackage;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface InspectionPackageRepository extends JpaRepository<InspectionPackage, String> {
    List<InspectionPackage> findByActiveTrueOrderByCodeAsc();

    Optional<InspectionPackage> findByCodeIgnoreCaseAndActiveTrue(String code);

    List<InspectionPackage> findAllByOrderByCodeAsc();
}
