package com.mekong.vehicle.entity;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.persistence.*;
import java.math.BigDecimal;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "vehicle_variants", schema = "public")
public class VehicleVariant {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "variant_id", nullable = false, updatable = false)
    private Integer id;

    @Column(name = "model_id", nullable = false)
    private Integer modelId;

    @Column(name = "variant_name", nullable = false, length = 80)
    private String variantName;

    @Column(name = "color_code", nullable = false, length = 16)
    private String colorCode;

    @Column(name = "engine_type", nullable = false, length = 40)
    private String engineType;

    @Column(name = "transmission", nullable = false, length = 32)
    private String transmission;

    @Column(name = "listed_price", nullable = false, precision = 15, scale = 2)
    private BigDecimal listedPrice;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "specifications", columnDefinition = "jsonb")
    private JsonNode specifications;

    @Column(name = "is_active", nullable = false)
    private boolean active = true;

    protected VehicleVariant() {
    }

    public Integer getId() { return id; }
    public Integer getModelId() { return modelId; }
    public String getVariantName() { return variantName; }
    public String getColorCode() { return colorCode; }
    public String getEngineType() { return engineType; }
    public String getTransmission() { return transmission; }
    public BigDecimal getListedPrice() { return listedPrice; }
    public JsonNode getSpecifications() { return specifications; }
    public boolean isActive() { return active; }
}
