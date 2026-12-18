package com.mekong.vehicle.entity;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "pdi_inspections", schema = "public")
public class PdiInspection {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "pdi_id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "vin", nullable = false, length = 17, updatable = false)
    private String vin;

    @Column(name = "inspected_by", nullable = false, updatable = false)
    private UUID inspectedBy;

    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "inspected_at", nullable = false, columnDefinition = "TIMESTAMPTZ", updatable = false)
    private OffsetDateTime inspectedAt;

    @Column(name = "battery_voltage", precision = 4, scale = 2)
    private BigDecimal batteryVoltage;

    @Column(name = "tire_pressure_ok", nullable = false)
    private boolean tirePressureOk = true;

    @Column(name = "exterior_interior_ok", nullable = false)
    private boolean exteriorInteriorOk = true;

    @Column(name = "fluid_levels_ok", nullable = false)
    private boolean fluidLevelsOk = true;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "checklist_details", nullable = false, columnDefinition = "jsonb")
    private JsonNode checklistDetails;

    @Enumerated(EnumType.STRING)
    @Column(name = "result", nullable = false, length = 16, updatable = false)
    private PdiResult result;

    @Column(name = "notes", columnDefinition = "text")
    private String notes;

    protected PdiInspection() {
    }

    public PdiInspection(
            String vin,
            UUID inspectedBy,
            OffsetDateTime inspectedAt,
            BigDecimal batteryVoltage,
            boolean tirePressureOk,
            boolean exteriorInteriorOk,
            boolean fluidLevelsOk,
            JsonNode checklistDetails,
            PdiResult result,
            String notes) {
        this.vin = vin;
        this.inspectedBy = inspectedBy;
        this.inspectedAt = inspectedAt;
        this.batteryVoltage = batteryVoltage;
        this.tirePressureOk = tirePressureOk;
        this.exteriorInteriorOk = exteriorInteriorOk;
        this.fluidLevelsOk = fluidLevelsOk;
        this.checklistDetails = checklistDetails;
        this.result = result;
        this.notes = notes;
    }

    public UUID getId() { return id; }
    public String getVin() { return vin; }
    public UUID getInspectedBy() { return inspectedBy; }
    public OffsetDateTime getInspectedAt() { return inspectedAt; }
    public BigDecimal getBatteryVoltage() { return batteryVoltage; }
    public boolean isTirePressureOk() { return tirePressureOk; }
    public boolean isExteriorInteriorOk() { return exteriorInteriorOk; }
    public boolean isFluidLevelsOk() { return fluidLevelsOk; }
    public JsonNode getChecklistDetails() { return checklistDetails; }
    public PdiResult getResult() { return result; }
    public String getNotes() { return notes; }
}
