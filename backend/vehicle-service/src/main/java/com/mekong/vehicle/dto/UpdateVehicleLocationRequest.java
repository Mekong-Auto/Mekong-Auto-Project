package com.mekong.vehicle.dto;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public class UpdateVehicleLocationRequest {
    @NotBlank
    @Size(max = 100)
    private String location;

    public String getLocation() { return location; }
    public void setLocation(String location) { this.location = location; }

    @JsonAnySetter
    public void rejectUnknown(String name, Object value) {
        throw new IllegalArgumentException("Unsupported location field: " + name);
    }
}
