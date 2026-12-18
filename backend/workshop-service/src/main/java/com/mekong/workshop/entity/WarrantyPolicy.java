package com.mekong.workshop.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.OffsetDateTime;

@Entity
@Table(name = "warranty_policies")
@Data
@NoArgsConstructor
public class WarrantyPolicy {
    @Id
    @Column(name = "policy_code", nullable = false, length = 64)
    private String policyCode;

    @Column(name = "model_code", nullable = false, unique = true, length = 64)
    private String modelCode;

    @Column(name = "warranty_months", nullable = false)
    private Integer warrantyMonths;

    @Column(name = "warranty_km_limit")
    private Integer warrantyKmLimit;

    @Column(nullable = false)
    private boolean active = true;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt;
}
