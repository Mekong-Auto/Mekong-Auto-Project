package com.mekong.vehicle.dto;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.databind.JsonNode;
import com.mekong.vehicle.entity.PdiResult;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.OffsetDateTime;

/**
 * Supports both TC_RBAC_07.1 fields (vin, pdiType, overallResult, checklistData, notes)
 * and structured PDI fields (result, checklistDetails, batteryVoltage, tirePressureOk,
 * exteriorInteriorOk, fluidLevelsOk, inspectedAt). Never accepts inspectedBy from body.
 */
public class RecordPdiRequest {
    private String vin;
    private String pdiType;
    private PdiResult overallResult;
    private PdiResult result;
    private JsonNode checklistData;
    private JsonNode checklistDetails;
    private BigDecimal batteryVoltage;
    private boolean tirePressureOk = true;
    private boolean exteriorInteriorOk = true;
    private boolean fluidLevelsOk = true;
    private OffsetDateTime inspectedAt;

    @Size(max = 1000)
    private String notes;

    public String getVin() { return vin; }
    public void setVin(String vin) { this.vin = vin; }
    public String getPdiType() { return pdiType; }
    public void setPdiType(String pdiType) { this.pdiType = pdiType; }
    public PdiResult getOverallResult() { return overallResult; }
    public void setOverallResult(PdiResult overallResult) { this.overallResult = overallResult; }
    public PdiResult getResult() { return result; }
    public void setResult(PdiResult result) { this.result = result; }
    public JsonNode getChecklistData() { return checklistData; }
    public void setChecklistData(JsonNode checklistData) { this.checklistData = checklistData; }
    public JsonNode getChecklistDetails() { return checklistDetails; }
    public void setChecklistDetails(JsonNode checklistDetails) { this.checklistDetails = checklistDetails; }
    public BigDecimal getBatteryVoltage() { return batteryVoltage; }
    public void setBatteryVoltage(BigDecimal batteryVoltage) { this.batteryVoltage = batteryVoltage; }
    public boolean isTirePressureOk() { return tirePressureOk; }
    public void setTirePressureOk(boolean tirePressureOk) { this.tirePressureOk = tirePressureOk; }
    public boolean isExteriorInteriorOk() { return exteriorInteriorOk; }
    public void setExteriorInteriorOk(boolean exteriorInteriorOk) { this.exteriorInteriorOk = exteriorInteriorOk; }
    public boolean isFluidLevelsOk() { return fluidLevelsOk; }
    public void setFluidLevelsOk(boolean fluidLevelsOk) { this.fluidLevelsOk = fluidLevelsOk; }
    public OffsetDateTime getInspectedAt() { return inspectedAt; }
    public void setInspectedAt(OffsetDateTime inspectedAt) { this.inspectedAt = inspectedAt; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }

    public PdiResult resolvedResult() {
        return result != null ? result : overallResult;
    }

    public JsonNode resolvedChecklist() {
        return checklistDetails != null ? checklistDetails : checklistData;
    }

    @JsonAnySetter
    public void rejectUnknown(String name, Object value) {
        throw new IllegalArgumentException("Unsupported PDI field: " + name);
    }
}
