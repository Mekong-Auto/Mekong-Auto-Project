package com.mekong.workshop.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.UUID;

@Entity
@Table(name = "maintenance_package_operations",
        uniqueConstraints = @UniqueConstraint(
                name = "uq_maintenance_package_operations_pair",
                columnNames = {"maintenance_package_id", "operation_id"}))
@Data
@NoArgsConstructor
public class MaintenancePackageOperation {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "maintenance_package_id", nullable = false)
    private UUID maintenancePackageId;

    @Column(name = "operation_id", nullable = false)
    private UUID operationId;

    @Column(name = "sort_order", nullable = false)
    private Integer sortOrder = 0;
}
