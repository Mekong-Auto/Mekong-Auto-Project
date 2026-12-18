package com.mekong.vehicle.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "vehicle_models", schema = "public")
public class VehicleModel {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "model_id", nullable = false, updatable = false)
    private Integer id;

    @Column(name = "model_code", nullable = false, unique = true, length = 32)
    private String modelCode;

    @Column(name = "model_name", nullable = false, length = 64)
    private String modelName;

    @Column(name = "segment", nullable = false, length = 16)
    private String segment;

    @Column(name = "manufacturer", nullable = false, length = 64)
    private String manufacturer;

    @Column(name = "description", columnDefinition = "text")
    private String description;

    @Column(name = "is_active", nullable = false)
    private boolean active = true;

    protected VehicleModel() {
    }

    public Integer getId() { return id; }
    public String getModelCode() { return modelCode; }
    public String getModelName() { return modelName; }
    public String getSegment() { return segment; }
    public String getManufacturer() { return manufacturer; }
    public String getDescription() { return description; }
    public boolean isActive() { return active; }
}
