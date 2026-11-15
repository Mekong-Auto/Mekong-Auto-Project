package com.mekong.parts.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

/**
 * DTO phản hồi thông tin chi tiết một dòng phụ tùng trong Lệnh sửa chữa (Job Card).
 */
public class JobCardPartResponseDTO {

    private UUID itemId;
    private UUID jobCardId;
    private UUID partId;
    private String partNumber;
    private String partName;
    private String unit;
    private Integer quantityRequested;
    private Integer quantityIssued;
    private BigDecimal unitPrice;
    private BigDecimal totalAmount;
    private JobCardPartStatus status;
    private UUID issuedBy;
    private LocalDateTime issuedAt;

    public JobCardPartResponseDTO() {
    }

    public JobCardPartResponseDTO(UUID itemId, UUID jobCardId, UUID partId, String partNumber,
                                 String partName, String unit, Integer quantityRequested,
                                 Integer quantityIssued, BigDecimal unitPrice, BigDecimal totalAmount,
                                 JobCardPartStatus status, UUID issuedBy, LocalDateTime issuedAt) {
        this.itemId = itemId;
        this.jobCardId = jobCardId;
        this.partId = partId;
        this.partNumber = partNumber;
        this.partName = partName;
        this.unit = unit;
        this.quantityRequested = quantityRequested;
        this.quantityIssued = quantityIssued;
        this.unitPrice = unitPrice;
        this.totalAmount = totalAmount;
        this.status = status;
        this.issuedBy = issuedBy;
        this.issuedAt = issuedAt;
    }

    public static Builder builder() {
        return new Builder();
    }

    public UUID getItemId() {
        return itemId;
    }

    public void setItemId(UUID itemId) {
        this.itemId = itemId;
    }

    public UUID getJobCardId() {
        return jobCardId;
    }

    public void setJobCardId(UUID jobCardId) {
        this.jobCardId = jobCardId;
    }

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

    public Integer getQuantityRequested() {
        return quantityRequested;
    }

    public void setQuantityRequested(Integer quantityRequested) {
        this.quantityRequested = quantityRequested;
    }

    public Integer getQuantityIssued() {
        return quantityIssued;
    }

    public void setQuantityIssued(Integer quantityIssued) {
        this.quantityIssued = quantityIssued;
    }

    public BigDecimal getUnitPrice() {
        return unitPrice;
    }

    public void setUnitPrice(BigDecimal unitPrice) {
        this.unitPrice = unitPrice;
    }

    public BigDecimal getTotalAmount() {
        return totalAmount;
    }

    public void setTotalAmount(BigDecimal totalAmount) {
        this.totalAmount = totalAmount;
    }

    public JobCardPartStatus getStatus() {
        return status;
    }

    public void setStatus(JobCardPartStatus status) {
        this.status = status;
    }

    public UUID getIssuedBy() {
        return issuedBy;
    }

    public void setIssuedBy(UUID issuedBy) {
        this.issuedBy = issuedBy;
    }

    public LocalDateTime getIssuedAt() {
        return issuedAt;
    }

    public void setIssuedAt(LocalDateTime issuedAt) {
        this.issuedAt = issuedAt;
    }

    public static class Builder {
        private UUID itemId;
        private UUID jobCardId;
        private UUID partId;
        private String partNumber;
        private String partName;
        private String unit;
        private Integer quantityRequested;
        private Integer quantityIssued;
        private BigDecimal unitPrice;
        private BigDecimal totalAmount;
        private JobCardPartStatus status;
        private UUID issuedBy;
        private LocalDateTime issuedAt;

        public Builder itemId(UUID itemId) {
            this.itemId = itemId;
            return this;
        }

        public Builder jobCardId(UUID jobCardId) {
            this.jobCardId = jobCardId;
            return this;
        }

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

        public Builder quantityRequested(Integer quantityRequested) {
            this.quantityRequested = quantityRequested;
            return this;
        }

        public Builder quantityIssued(Integer quantityIssued) {
            this.quantityIssued = quantityIssued;
            return this;
        }

        public Builder unitPrice(BigDecimal unitPrice) {
            this.unitPrice = unitPrice;
            return this;
        }

        public Builder totalAmount(BigDecimal totalAmount) {
            this.totalAmount = totalAmount;
            return this;
        }

        public Builder status(JobCardPartStatus status) {
            this.status = status;
            return this;
        }

        public Builder issuedBy(UUID issuedBy) {
            this.issuedBy = issuedBy;
            return this;
        }

        public Builder issuedAt(LocalDateTime issuedAt) {
            this.issuedAt = issuedAt;
            return this;
        }

        public JobCardPartResponseDTO build() {
            return new JobCardPartResponseDTO(itemId, jobCardId, partId, partNumber,
                    partName, unit, quantityRequested, quantityIssued, unitPrice,
                    totalAmount, status, issuedBy, issuedAt);
        }
    }
}
