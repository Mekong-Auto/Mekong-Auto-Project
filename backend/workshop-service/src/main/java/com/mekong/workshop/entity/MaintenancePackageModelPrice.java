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

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "maintenance_package_model_prices",
        uniqueConstraints = @UniqueConstraint(
                name = "uq_maintenance_package_model_price",
                columnNames = {"maintenance_package_id", "model_code"}))
@Data
@NoArgsConstructor
public class MaintenancePackageModelPrice {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "maintenance_package_id", nullable = false)
    private UUID maintenancePackageId;

    @Column(name = "model_code", nullable = false, length = 64)
    private String modelCode;

    @Column(name = "labor_cost", nullable = false, precision = 15, scale = 2)
    private BigDecimal laborCost;

    @Column(name = "parts_cost", nullable = false, precision = 15, scale = 2)
    private BigDecimal partsCost;

    @Column(name = "estimated_cost", nullable = false, precision = 15, scale = 2)
    private BigDecimal estimatedCost;

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt;
}
