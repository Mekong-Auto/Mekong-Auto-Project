package com.mekong.vehicle.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "vehicle_models", schema = "public")
public class VehicleModelEntity {
    @Id
    @Column(name = "model_id")
    private Integer modelId;

    @Column(name = "model_code", nullable = false, length = 32)
    private String modelCode;

    @Column(name = "model_name", nullable = false, length = 64)
    private String modelName;

    @Column(name = "segment", nullable = false, length = 16)
    private String segment;

    @Column(name = "manufacturer", nullable = false, length = 64)
    private String manufacturer;

    @Column(name = "is_active", nullable = false)
    private boolean active;

    protected VehicleModelEntity() {
    }

    public Integer getModelId() { return modelId; }
    public String getModelCode() { return modelCode; }
    public String getModelName() { return modelName; }
    public String getSegment() { return segment; }
    public String getManufacturer() { return manufacturer; }
}
