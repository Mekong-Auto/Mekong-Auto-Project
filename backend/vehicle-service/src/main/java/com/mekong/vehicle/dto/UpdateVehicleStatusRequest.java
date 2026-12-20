package com.mekong.vehicle.dto;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.mekong.vehicle.entity.VehicleInventoryStatus;
import jakarta.validation.constraints.NotNull;

public class UpdateVehicleStatusRequest {
    @NotNull
    private VehicleInventoryStatus targetStatus;

    public VehicleInventoryStatus getTargetStatus() { return targetStatus; }
    public void setTargetStatus(VehicleInventoryStatus targetStatus) { this.targetStatus = targetStatus; }

    @JsonAnySetter
    public void rejectUnknown(String name, Object value) {
        throw new IllegalArgumentException("Unsupported status field: " + name);
    }
}
