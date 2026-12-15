package com.mekong.workshop.repository;

import com.mekong.workshop.entity.MaintenancePackage;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface MaintenancePackageRepository extends JpaRepository<MaintenancePackage, UUID> {
    java.util.Optional<MaintenancePackage> findByCodeIgnoreCaseAndActiveTrue(String code);
    List<MaintenancePackage> findByActiveTrueAndMileageMilestone(Integer mileageMilestone);
    List<MaintenancePackage> findByActiveTrueOrderByMileageMilestoneAsc();
    List<MaintenancePackage> findAllByOrderByMileageMilestoneAsc();
}
