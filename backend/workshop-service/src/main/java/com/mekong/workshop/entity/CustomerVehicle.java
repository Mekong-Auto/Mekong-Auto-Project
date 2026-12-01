package com.mekong.workshop.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.UUID;
import java.time.LocalDate;

@Entity
@Table(name = "customer_vehicles")
@Data
@NoArgsConstructor
@AllArgsConstructor
public class CustomerVehicle {

    @Id
    @Column(length = 17)
    private String vin;

    @Column(name = "license_plate", nullable = false, length = 16)
    private String licensePlate;

    @Column(name = "customer_id", nullable = false)
    private UUID customerId;

    @Column(name = "customer_name", length = 160)
    private String customerName;

    @Column(name = "customer_phone", length = 20)
    private String customerPhone;

    @Column(nullable = false, length = 32)
    private String brand;

    @Column(nullable = false, length = 64)
    private String model;

    @Column(length = 64)
    private String variant;

    @Column(length = 32)
    private String color;

    @Column(name = "production_year", nullable = false)
    private Short productionYear;

    @Column(name = "current_mileage", nullable = false)
    private Integer currentMileage;

    @Column(name = "warranty_end_date")
    private LocalDate warrantyEndDate;

    @Column(name = "warranty_km_limit")
    private Integer warrantyKmLimit;

    @Column(name = "delivered_at")
    private LocalDate deliveredAt;

    @Column(name = "model_code")
    private String modelCode;
}
