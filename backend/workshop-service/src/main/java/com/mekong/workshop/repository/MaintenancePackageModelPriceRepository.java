package com.mekong.workshop.repository;

import com.mekong.workshop.entity.MaintenancePackageModelPrice;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface MaintenancePackageModelPriceRepository
        extends JpaRepository<MaintenancePackageModelPrice, UUID> {
    List<MaintenancePackageModelPrice> findByMaintenancePackageIdInAndModelCodeIgnoreCase(
            List<UUID> maintenancePackageIds, String modelCode);

    List<MaintenancePackageModelPrice> findByMaintenancePackageIdOrderByModelCodeAsc(UUID maintenancePackageId);
}
