package com.mekong.vehicle.dto;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import java.util.List;

public class BatchVinLookupRequest {
    @NotEmpty
    @Size(max = 100)
    private List<String> vins;

    public List<String> getVins() { return vins; }
    public void setVins(List<String> vins) { this.vins = vins; }

    @JsonAnySetter
    public void rejectUnknown(String name, Object value) {
        throw new IllegalArgumentException("Unsupported batch lookup field: " + name);
    }
}
