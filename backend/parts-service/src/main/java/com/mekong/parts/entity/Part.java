package com.mekong.parts.entity;

import com.mekong.parts.dto.PartCommercialStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.math.BigDecimal;
import java.util.Objects;
import java.util.UUID;

/**
 * Entity ánh xạ bảng public.parts trong database mekong_parts.
 * Quản lý danh mục định danh phụ tùng xe Toyota/Lexus chuẩn 3S.
 */
@Entity
@Table(name = "parts", schema = "public")
public class Part {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "part_id", nullable = false, updatable = false)
    private UUID partId;

    @Column(name = "part_number", nullable = false, length = 64, unique = true)
    private String partNumber;

    @Column(name = "part_name", nullable = false, length = 128)
    private String partName;

    @Column(name = "unit", nullable = false, length = 16)
    private String unit;

    @Column(name = "unit_cost", nullable = false, precision = 15, scale = 2)
    private BigDecimal unitCost;

    @Column(name = "retail_price", nullable = false, precision = 15, scale = 2)
    private BigDecimal retailPrice;

    @Column(name = "warranty_months", nullable = false)
    private Short warrantyMonths = 0;

    @Column(name = "min_safety_stock", nullable = false)
    private Integer minSafetyStock = 0;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private PartCommercialStatus status = PartCommercialStatus.ACTIVE;

    public Part() {
    }

    public Part(UUID partId, String partNumber, String partName, String unit,
                BigDecimal unitCost, BigDecimal retailPrice, Short warrantyMonths, Integer minSafetyStock) {
        this(partId, partNumber, partName, unit, unitCost, retailPrice, warrantyMonths, minSafetyStock, PartCommercialStatus.ACTIVE);
    }

    public Part(UUID partId, String partNumber, String partName, String unit,
                BigDecimal unitCost, BigDecimal retailPrice, Short warrantyMonths, Integer minSafetyStock,
                PartCommercialStatus status) {
        this.partId = partId;
        this.partNumber = partNumber;
        this.partName = partName;
        this.unit = unit;
        this.unitCost = unitCost;
        this.retailPrice = retailPrice;
        this.warrantyMonths = warrantyMonths != null ? warrantyMonths : 0;
        this.minSafetyStock = minSafetyStock != null ? minSafetyStock : 0;
        this.status = status != null ? status : PartCommercialStatus.ACTIVE;
    }

    public static Builder builder() {
        return new Builder();
    }

    public static class Builder {
        private UUID partId;
        private String partNumber;
        private String partName;
        private String unit;
        private BigDecimal unitCost;
        private BigDecimal retailPrice;
        private Short warrantyMonths = 0;
        private Integer minSafetyStock = 0;
        private PartCommercialStatus status = PartCommercialStatus.ACTIVE;

        public Builder partId(UUID partId) {
            this.partId = partId;
            return this;
        }

        public Builder partNumber(String partNumber) {
            this.partNumber = partNumber;
            return this;
        }

        public Builder partName(String partName) {
            this.partName = partName;
            return this;
        }

        public Builder unit(String unit) {
            this.unit = unit;
            return this;
        }

        public Builder unitCost(BigDecimal unitCost) {
            this.unitCost = unitCost;
            return this;
        }

        public Builder retailPrice(BigDecimal retailPrice) {
            this.retailPrice = retailPrice;
            return this;
        }

        public Builder warrantyMonths(Short warrantyMonths) {
            this.warrantyMonths = warrantyMonths;
            return this;
        }

        public Builder warrantyMonths(Integer warrantyMonths) {
            this.warrantyMonths = warrantyMonths != null ? warrantyMonths.shortValue() : 0;
            return this;
        }

        public Builder minSafetyStock(Integer minSafetyStock) {
            this.minSafetyStock = minSafetyStock;
            return this;
        }

        public Builder status(PartCommercialStatus status) {
            this.status = status != null ? status : PartCommercialStatus.ACTIVE;
            return this;
        }

        public Part build() {
            return new Part(partId, partNumber, partName, unit, unitCost, retailPrice, warrantyMonths, minSafetyStock, status);
        }
    }

    // Getters and Setters
    public UUID getPartId() {
        return partId;
    }

    public void setPartId(UUID partId) {
        this.partId = partId;
    }

    public String getPartNumber() {
        return partNumber;
    }

    public void setPartNumber(String partNumber) {
        this.partNumber = partNumber;
    }

    public String getPartName() {
        return partName;
    }

    public void setPartName(String partName) {
        this.partName = partName;
    }

    public String getUnit() {
        return unit;
    }

    public void setUnit(String unit) {
        this.unit = unit;
    }

    public BigDecimal getUnitCost() {
        return unitCost;
    }

    public void setUnitCost(BigDecimal unitCost) {
        this.unitCost = unitCost;
    }

    public BigDecimal getRetailPrice() {
        return retailPrice;
    }

    public void setRetailPrice(BigDecimal retailPrice) {
        this.retailPrice = retailPrice;
    }

    public Short getWarrantyMonths() {
        return warrantyMonths;
    }

    public void setWarrantyMonths(Short warrantyMonths) {
        this.warrantyMonths = warrantyMonths;
    }

    public Integer getMinSafetyStock() {
        return minSafetyStock;
    }

    public void setMinSafetyStock(Integer minSafetyStock) {
        this.minSafetyStock = minSafetyStock;
    }

    public com.mekong.parts.dto.PartCommercialStatus getStatus() {
        return status;
    }

    public void setStatus(com.mekong.parts.dto.PartCommercialStatus status) {
        this.status = status != null ? status : com.mekong.parts.dto.PartCommercialStatus.ACTIVE;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || getClass() != o.getClass()) return false;
        Part part = (Part) o;
        return Objects.equals(partId, part.partId) || Objects.equals(partNumber, part.partNumber);
    }

    @Override
    public int hashCode() {
        return Objects.hash(partId, partNumber);
    }
}
