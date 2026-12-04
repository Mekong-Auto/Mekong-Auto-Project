package com.mekong.workshop.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "service_operations")
@Data
@NoArgsConstructor
public class ServiceOperation {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "operation_code", nullable = false, unique = true, length = 64)
    private String operationCode;

    @Column(nullable = false, length = 128)
    private String name;

    @Column(nullable = false, length = 64)
    private String category;

    @Column(name = "standard_labor_hours", nullable = false, precision = 4, scale = 2)
    private BigDecimal standardLaborHours;

    @Column(name = "default_hourly_rate", nullable = false, precision = 15, scale = 2)
    private BigDecimal defaultHourlyRate;

    @Column(length = 64)
    private String model;

    @Column(nullable = false)
    private boolean active = true;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;
}
