package com.mekong.vehicle.entity;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Entity
@Table(name = "vehicles")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class VehicleEntity {

    @Id
    private String vin;

    private String modelName;
    private String version;
    private String color;
    private String engineNumber;
    private String status; // IN_STOCK, LOCKED_HOLD, SOLD, IN_WORKSHOP, DELIVERED
    private String lockedByStaffId;
    private LocalDateTime lockedUntil;
    private Long basePrice;
}

