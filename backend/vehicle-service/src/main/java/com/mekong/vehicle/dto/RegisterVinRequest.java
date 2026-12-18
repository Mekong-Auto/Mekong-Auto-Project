package com.mekong.vehicle.dto;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.mekong.vehicle.entity.VehicleInventoryStatus;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.UUID;

public class RegisterVinRequest {
    @NotBlank
    private String vin;

    @NotNull
    private Integer variantId;

    private UUID shipmentId;

    @NotBlank
    @Size(max = 32)
    private String engineNumber;

    @NotBlank
    @Size(max = 32)
    private String color;

    @NotNull
    private VehicleInventoryStatus status;

    @NotBlank
    @Size(max = 100)
    private String location;

    private LocalDate arrivalDate;
    private LocalDate expectedArrivalDate;

    public String getVin() { return vin; }
    public void setVin(String vin) { this.vin = vin; }
    public Integer getVariantId() { return variantId; }
    public void setVariantId(Integer variantId) { this.variantId = variantId; }
    public UUID getShipmentId() { return shipmentId; }
    public void setShipmentId(UUID shipmentId) { this.shipmentId = shipmentId; }
    public String getEngineNumber() { return engineNumber; }
    public void setEngineNumber(String engineNumber) { this.engineNumber = engineNumber; }
    public String getColor() { return color; }
    public void setColor(String color) { this.color = color; }
    public VehicleInventoryStatus getStatus() { return status; }
    public void setStatus(VehicleInventoryStatus status) { this.status = status; }
    public String getLocation() { return location; }
    public void setLocation(String location) { this.location = location; }
    public LocalDate getArrivalDate() { return arrivalDate; }
    public void setArrivalDate(LocalDate arrivalDate) { this.arrivalDate = arrivalDate; }
    public LocalDate getExpectedArrivalDate() { return expectedArrivalDate; }
    public void setExpectedArrivalDate(LocalDate expectedArrivalDate) { this.expectedArrivalDate = expectedArrivalDate; }

    @JsonAnySetter
    public void rejectUnknown(String name, Object value) {
        throw new IllegalArgumentException("Unsupported inventory field: " + name);
    }
}
