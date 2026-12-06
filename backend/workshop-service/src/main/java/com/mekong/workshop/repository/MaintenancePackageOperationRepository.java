package com.mekong.workshop.repository;

import com.mekong.workshop.entity.MaintenancePackageOperation;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface MaintenancePackageOperationRepository
        extends JpaRepository<MaintenancePackageOperation, UUID> {
    List<MaintenancePackageOperation> findByMaintenancePackageIdOrderBySortOrderAscOperationIdAsc(
            UUID maintenancePackageId);
    List<MaintenancePackageOperation> findByMaintenancePackageIdInOrderBySortOrderAscOperationIdAsc(
            List<UUID> maintenancePackageIds);
}
