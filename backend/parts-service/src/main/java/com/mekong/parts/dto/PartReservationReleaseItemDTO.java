package com.mekong.parts.dto;

import java.util.UUID;

/**
 * Chi tiết phụ tùng được giải phóng giữ chỗ.
 */
public class PartReservationReleaseItemDTO {

    private UUID itemId;
    private UUID partId;
    private String partNumber;
    private String partName;
    private String unit;
    private Integer quantityReservedBefore;
    private Integer quantityIssued;
    private Integer quantityReleased;
    private Integer quantityOnHand;
    private Integer quantityReservedAfter;
    private Integer quantityAvailableAfter;

    public PartReservationReleaseItemDTO() {
    }

    public PartReservationReleaseItemDTO(UUID itemId, UUID partId, String partNumber, String partName,
                                         String unit, Integer quantityReservedBefore, Integer quantityIssued,
                                         Integer quantityReleased, Integer quantityOnHand,
                                         Integer quantityReservedAfter, Integer quantityAvailableAfter) {
        this.itemId = itemId;
        this.partId = partId;
        this.partNumber = partNumber;
        this.partName = partName;
        this.unit = unit;
        this.quantityReservedBefore = quantityReservedBefore;
        this.quantityIssued = quantityIssued;
        this.quantityReleased = quantityReleased;
        this.quantityOnHand = quantityOnHand;
        this.quantityReservedAfter = quantityReservedAfter;
        this.quantityAvailableAfter = quantityAvailableAfter;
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

    public Integer getQuantityReservedBefore() {
        return quantityReservedBefore;
    }

    public void setQuantityReservedBefore(Integer quantityReservedBefore) {
        this.quantityReservedBefore = quantityReservedBefore;
    }

    public Integer getQuantityIssued() {
        return quantityIssued;
    }

    public void setQuantityIssued(Integer quantityIssued) {
        this.quantityIssued = quantityIssued;
    }

    public Integer getQuantityReleased() {
        return quantityReleased;
    }

    public void setQuantityReleased(Integer quantityReleased) {
        this.quantityReleased = quantityReleased;
    }

    public Integer getQuantityOnHand() {
        return quantityOnHand;
    }

    public void setQuantityOnHand(Integer quantityOnHand) {
        this.quantityOnHand = quantityOnHand;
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

    public static class Builder {
        private UUID itemId;
        private UUID partId;
        private String partNumber;
        private String partName;
        private String unit;
        private Integer quantityReservedBefore;
        private Integer quantityIssued;
        private Integer quantityReleased;
        private Integer quantityOnHand;
        private Integer quantityReservedAfter;
        private Integer quantityAvailableAfter;

        public Builder itemId(UUID itemId) {
            this.itemId = itemId;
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

        public Builder quantityReservedBefore(Integer quantityReservedBefore) {
            this.quantityReservedBefore = quantityReservedBefore;
            return this;
        }

        public Builder quantityIssued(Integer quantityIssued) {
            this.quantityIssued = quantityIssued;
            return this;
        }

        public Builder quantityReleased(Integer quantityReleased) {
            this.quantityReleased = quantityReleased;
            return this;
        }

        public Builder quantityOnHand(Integer quantityOnHand) {
            this.quantityOnHand = quantityOnHand;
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

        public PartReservationReleaseItemDTO build() {
            return new PartReservationReleaseItemDTO(itemId, partId, partNumber, partName,
                    unit, quantityReservedBefore, quantityIssued, quantityReleased,
                    quantityOnHand, quantityReservedAfter, quantityAvailableAfter);
        }
    }
}
