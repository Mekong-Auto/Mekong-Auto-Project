package com.mekong.vehicle.dto;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.mekong.vehicle.entity.ShipmentStatus;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

public class CreateShipmentRequest {
    @NotBlank
    @Size(max = 32)
    private String shipmentCode;

    @NotBlank
    @Size(max = 64)
    private String oemOrderRef;

    private LocalDate departureDate;
    private LocalDate expectedArrivalDate;

    @NotNull
    private ShipmentStatus status;

    public String getShipmentCode() { return shipmentCode; }
    public void setShipmentCode(String shipmentCode) { this.shipmentCode = shipmentCode; }
    public String getOemOrderRef() { return oemOrderRef; }
    public void setOemOrderRef(String oemOrderRef) { this.oemOrderRef = oemOrderRef; }
    public LocalDate getDepartureDate() { return departureDate; }
    public void setDepartureDate(LocalDate departureDate) { this.departureDate = departureDate; }
    public LocalDate getExpectedArrivalDate() { return expectedArrivalDate; }
    public void setExpectedArrivalDate(LocalDate expectedArrivalDate) { this.expectedArrivalDate = expectedArrivalDate; }
    public ShipmentStatus getStatus() { return status; }
    public void setStatus(ShipmentStatus status) { this.status = status; }

    @JsonAnySetter
    public void rejectUnknown(String name, Object value) {
        throw new IllegalArgumentException("Unsupported shipment field: " + name);
    }
}
