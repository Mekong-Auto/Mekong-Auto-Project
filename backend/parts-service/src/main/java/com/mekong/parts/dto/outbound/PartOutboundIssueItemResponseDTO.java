package com.mekong.parts.dto.outbound;

import java.util.UUID;

/**
 * DTO chi tiết phản hồi từng dòng phụ tùng được xuất kho thực tế.
 */
public class PartOutboundIssueItemResponseDTO {

    private UUID issueItemId;
    private UUID reservationItemId;
    private UUID partId;
    private String partNumber;
    private String partName;
    private String unit;
    private Integer quantityIssuedThisTime;
    private Integer quantityReserved;
    private Integer totalQuantityIssued;
    private Integer quantityRemaining;
    private Integer quantityOnHandAfter;
    private Integer quantityReservedAfter;
    private Integer quantityAvailableAfter;
    private UUID stockTransactionId;

    public PartOutboundIssueItemResponseDTO() {
    }

    public PartOutboundIssueItemResponseDTO(UUID issueItemId, UUID reservationItemId, UUID partId,
                                           String partNumber, String partName, String unit,
                                           Integer quantityIssuedThisTime, Integer quantityReserved,
                                           Integer totalQuantityIssued, Integer quantityRemaining,
                                           Integer quantityOnHandAfter, Integer quantityReservedAfter,
                                           Integer quantityAvailableAfter, UUID stockTransactionId) {
        this.issueItemId = issueItemId;
        this.reservationItemId = reservationItemId;
        this.partId = partId;
        this.partNumber = partNumber;
        this.partName = partName;
        this.unit = unit;
        this.quantityIssuedThisTime = quantityIssuedThisTime;
        this.quantityReserved = quantityReserved;
        this.totalQuantityIssued = totalQuantityIssued;
        this.quantityRemaining = quantityRemaining;
        this.quantityOnHandAfter = quantityOnHandAfter;
        this.quantityReservedAfter = quantityReservedAfter;
        this.quantityAvailableAfter = quantityAvailableAfter;
        this.stockTransactionId = stockTransactionId;
    }

    public static Builder builder() {
        return new Builder();
    }

    public UUID getIssueItemId() {
        return issueItemId;
    }

    public void setIssueItemId(UUID issueItemId) {
        this.issueItemId = issueItemId;
    }

    public UUID getReservationItemId() {
        return reservationItemId;
    }

    public void setReservationItemId(UUID reservationItemId) {
        this.reservationItemId = reservationItemId;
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

    public Integer getQuantityIssuedThisTime() {
        return quantityIssuedThisTime;
    }

    public void setQuantityIssuedThisTime(Integer quantityIssuedThisTime) {
        this.quantityIssuedThisTime = quantityIssuedThisTime;
    }

    public Integer getQuantityReserved() {
        return quantityReserved;
    }

    public void setQuantityReserved(Integer quantityReserved) {
        this.quantityReserved = quantityReserved;
    }

    public Integer getTotalQuantityIssued() {
        return totalQuantityIssued;
    }

    public void setTotalQuantityIssued(Integer totalQuantityIssued) {
        this.totalQuantityIssued = totalQuantityIssued;
    }

    public Integer getQuantityRemaining() {
        return quantityRemaining;
    }

    public void setQuantityRemaining(Integer quantityRemaining) {
        this.quantityRemaining = quantityRemaining;
    }

    public Integer getQuantityOnHandAfter() {
        return quantityOnHandAfter;
    }

    public void setQuantityOnHandAfter(Integer quantityOnHandAfter) {
        this.quantityOnHandAfter = quantityOnHandAfter;
    }

    public Integer getQuantityReservedAfter() {
        return quantityReservedAfter;
    }

    public void setQuantityReservedAfter(Integer quantityReservedAfter) {
        this.quantityReservedAfter = quantityReservedAfter;
    }

    public Integer getQuantityAvailableAfter() {
        return quantityAvailableAfter;
    }

    public void setQuantityAvailableAfter(Integer quantityAvailableAfter) {
        this.quantityAvailableAfter = quantityAvailableAfter;
    }

    public UUID getStockTransactionId() {
        return stockTransactionId;
    }

    public void setStockTransactionId(UUID stockTransactionId) {
        this.stockTransactionId = stockTransactionId;
    }

    public static class Builder {
        private UUID issueItemId;
        private UUID reservationItemId;
        private UUID partId;
        private String partNumber;
        private String partName;
        private String unit;
        private Integer quantityIssuedThisTime;
        private Integer quantityReserved;
        private Integer totalQuantityIssued;
        private Integer quantityRemaining;
        private Integer quantityOnHandAfter;
        private Integer quantityReservedAfter;
        private Integer quantityAvailableAfter;
        private UUID stockTransactionId;

        public Builder issueItemId(UUID issueItemId) {
            this.issueItemId = issueItemId;
            return this;
        }

        public Builder reservationItemId(UUID reservationItemId) {
            this.reservationItemId = reservationItemId;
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

        public Builder quantityIssuedThisTime(Integer quantityIssuedThisTime) {
            this.quantityIssuedThisTime = quantityIssuedThisTime;
            return this;
        }

        public Builder quantityReserved(Integer quantityReserved) {
            this.quantityReserved = quantityReserved;
            return this;
        }

        public Builder totalQuantityIssued(Integer totalQuantityIssued) {
            this.totalQuantityIssued = totalQuantityIssued;
            return this;
        }

        public Builder quantityRemaining(Integer quantityRemaining) {
            this.quantityRemaining = quantityRemaining;
            return this;
        }

        public Builder quantityOnHandAfter(Integer quantityOnHandAfter) {
            this.quantityOnHandAfter = quantityOnHandAfter;
            return this;
        }

        public Builder quantityReservedAfter(Integer quantityReservedAfter) {
            this.quantityReservedAfter = quantityReservedAfter;
            return this;
        }

        public Builder quantityAvailableAfter(Integer quantityAvailableAfter) {
            this.quantityAvailableAfter = quantityAvailableAfter;
            return this;
        }

        public Builder stockTransactionId(UUID stockTransactionId) {
            this.stockTransactionId = stockTransactionId;
            return this;
        }

        public PartOutboundIssueItemResponseDTO build() {
            return new PartOutboundIssueItemResponseDTO(issueItemId, reservationItemId, partId,
                    partNumber, partName, unit, quantityIssuedThisTime, quantityReserved,
                    totalQuantityIssued, quantityRemaining, quantityOnHandAfter, quantityReservedAfter,
                    quantityAvailableAfter, stockTransactionId);
        }
    }
}
