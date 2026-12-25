package com.mekong.sales.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;

public class VehicleCommercialStatusBatchRequest {
    public static final int MAX_BATCH_SIZE = 100;

    @NotEmpty(message = "vins must not be empty")
    @Size(max = MAX_BATCH_SIZE, message = "vins must contain at most " + MAX_BATCH_SIZE + " items")
    private List<@NotBlank(message = "vin must not be blank")
            @Pattern(regexp = CreateVinReservationRequest.VIN_PATTERN, message = "Invalid VIN format") String> vins;

    public List<String> getVins() {
        return vins;
    }

    public void setVins(List<String> rawVins) {
        if (rawVins == null) {
            this.vins = null;
            return;
        }
        this.vins = rawVins.stream()
                .map(CreateVinReservationRequest::normalizeVin)
                .toList();
    }

    public List<String> normalizedDistinctVins() {
        if (vins == null) {
            return List.of();
        }
        return vins.stream()
                .map(CreateVinReservationRequest::normalizeVin)
                .distinct()
                .toList();
    }

    @JsonAnySetter
    public void rejectUnknown(String name, Object value) {
        throw new IllegalArgumentException("Unsupported field: " + name);
    }
}
