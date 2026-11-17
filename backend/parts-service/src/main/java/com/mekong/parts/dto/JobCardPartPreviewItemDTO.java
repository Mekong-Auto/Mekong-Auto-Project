package com.mekong.parts.dto;

import java.math.BigDecimal;
import java.util.UUID;

/**
 * DTO chi tiết một dòng phụ tùng trong kết quả xem trước cấp phát (Preview Outbound) theo Lệnh sửa chữa.
 */
public class JobCardPartPreviewItemDTO {

    private UUID itemId;
    private UUID jobCardId;
    private UUID partId;
    private String partNumber;
    private String partName;
    private String unit;
    private BigDecimal unitPrice;
    private Integer quantityRequested;
    private Integer quantityIssued;
    private Integer quantityRemaining;
    private Integer quantityOnHand;
    private Integer quantityReserved;
    private Integer quantityAvailable;
    private JobCardPartStatus status;
    private String fulfillmentStatus; // SUFFICIENT_STOCK, INSUFFICIENT_STOCK, ALREADY_COMPLETED, NOT_ALLOWED_STATUS
    private Integer shortageQuantity;
    private Boolean canFulfill;
    private String message;

    public JobCardPartPreviewItemDTO() {
    }

    public JobCardPartPreviewItemDTO(UUID itemId, UUID jobCardId, UUID partId, String partNumber,
                                     String partName, String unit, BigDecimal unitPrice,
                                     Integer quantityRequested, Integer quantityIssued,
                                     Integer quantityRemaining, Integer quantityOnHand,
                                     Integer quantityReserved, Integer quantityAvailable,
                                     JobCardPartStatus status, String fulfillmentStatus,
                                     Integer shortageQuantity, Boolean canFulfill, String message) {
        this.itemId = itemId;
        this.jobCardId = jobCardId;
        this.partId = partId;
        this.partNumber = partNumber;
        this.partName = partName;
        this.unit = unit;
        this.unitPrice = unitPrice;
        this.quantityRequested = quantityRequested;
        this.quantityIssued = quantityIssued;
        this.quantityRemaining = quantityRemaining;
        this.quantityOnHand = quantityOnHand;
        this.quantityReserved = quantityReserved;
        this.quantityAvailable = quantityAvailable;
        this.status = status;
        this.fulfillmentStatus = fulfillmentStatus;
        this.shortageQuantity = shortageQuantity;
        this.canFulfill = canFulfill;
        this.message = message;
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

    public BigDecimal getUnitPrice() {
        return unitPrice;
    }

    public void setUnitPrice(BigDecimal unitPrice) {
        this.unitPrice = unitPrice;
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

    public Integer getQuantityRemaining() {
        return quantityRemaining;
    }

    public void setQuantityRemaining(Integer quantityRemaining) {
        this.quantityRemaining = quantityRemaining;
    }

    public Integer getQuantityOnHand() {
        return quantityOnHand;
    }

    public void setQuantityOnHand(Integer quantityOnHand) {
        this.quantityOnHand = quantityOnHand;
    }

    public Integer getQuantityReserved() {
        return quantityReserved;
    }

    public void setQuantityReserved(Integer quantityReserved) {
        this.quantityReserved = quantityReserved;
    }

    public Integer getQuantityAvailable() {
        return quantityAvailable;
    }

    public void setQuantityAvailable(Integer quantityAvailable) {
        this.quantityAvailable = quantityAvailable;
    }

    public JobCardPartStatus getStatus() {
        return status;
    }

    public void setStatus(JobCardPartStatus status) {
        this.status = status;
    }

    public String getFulfillmentStatus() {
        return fulfillmentStatus;
    }

    public void setFulfillmentStatus(String fulfillmentStatus) {
        this.fulfillmentStatus = fulfillmentStatus;
    }

    public Integer getShortageQuantity() {
        return shortageQuantity;
    }

    public void setShortageQuantity(Integer shortageQuantity) {
        this.shortageQuantity = shortageQuantity;
    }

    public Boolean getCanFulfill() {
        return canFulfill;
    }

    public void setCanFulfill(Boolean canFulfill) {
        this.canFulfill = canFulfill;
    }

    public String getMessage() {
        return message;
    }

    public void setMessage(String message) {
        this.message = message;
    }

    public static class Builder {
        private UUID itemId;
        private UUID jobCardId;
        private UUID partId;
        private String partNumber;
        private String partName;
        private String unit;
        private BigDecimal unitPrice;
        private Integer quantityRequested;
        private Integer quantityIssued;
        private Integer quantityRemaining;
        private Integer quantityOnHand;
        private Integer quantityReserved;
        private Integer quantityAvailable;
        private JobCardPartStatus status;
        private String fulfillmentStatus;
        private Integer shortageQuantity;
        private Boolean canFulfill;
        private String message;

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

        public Builder unitPrice(BigDecimal unitPrice) {
            this.unitPrice = unitPrice;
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

        public Builder quantityRemaining(Integer quantityRemaining) {
            this.quantityRemaining = quantityRemaining;
            return this;
        }

        public Builder quantityOnHand(Integer quantityOnHand) {
            this.quantityOnHand = quantityOnHand;
            return this;
        }

        public Builder quantityReserved(Integer quantityReserved) {
            this.quantityReserved = quantityReserved;
            return this;
        }

        public Builder quantityAvailable(Integer quantityAvailable) {
            this.quantityAvailable = quantityAvailable;
            return this;
        }

        public Builder status(JobCardPartStatus status) {
            this.status = status;
            return this;
        }

        public Builder fulfillmentStatus(String fulfillmentStatus) {
            this.fulfillmentStatus = fulfillmentStatus;
            return this;
        }

        public Builder shortageQuantity(Integer shortageQuantity) {
            this.shortageQuantity = shortageQuantity;
            return this;
        }

        public Builder canFulfill(Boolean canFulfill) {
            this.canFulfill = canFulfill;
            return this;
        }

        public Builder message(String message) {
            this.message = message;
            return this;
        }

        public JobCardPartPreviewItemDTO build() {
            return new JobCardPartPreviewItemDTO(itemId, jobCardId, partId, partNumber,
                    partName, unit, unitPrice, quantityRequested, quantityIssued,
                    quantityRemaining, quantityOnHand, quantityReserved, quantityAvailable,
                    status, fulfillmentStatus, shortageQuantity, canFulfill, message);
        }
    }
}
