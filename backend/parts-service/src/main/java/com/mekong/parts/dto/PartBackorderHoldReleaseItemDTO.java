package com.mekong.parts.dto;

import java.util.UUID;

public class PartBackorderHoldReleaseItemDTO {

    private UUID holdId;
    private UUID partId;
    private String partNumber;
    private int quantityReleased;
    private int remainingHeldQuantity;
    private PartBackorderHoldStatus status;

    public PartBackorderHoldReleaseItemDTO() {
    }

    public PartBackorderHoldReleaseItemDTO(UUID holdId, UUID partId, String partNumber,
                                          int quantityReleased, int remainingHeldQuantity,
                                          PartBackorderHoldStatus status) {
        this.holdId = holdId;
        this.partId = partId;
        this.partNumber = partNumber;
        this.quantityReleased = quantityReleased;
        this.remainingHeldQuantity = remainingHeldQuantity;
        this.status = status;
    }

    public static Builder builder() {
        return new Builder();
    }

    public UUID getHoldId() {
        return holdId;
    }

    public void setHoldId(UUID holdId) {
        this.holdId = holdId;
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

    public int getQuantityReleased() {
        return quantityReleased;
    }

    public void setQuantityReleased(int quantityReleased) {
        this.quantityReleased = quantityReleased;
    }

    public int getRemainingHeldQuantity() {
        return remainingHeldQuantity;
    }

    public void setRemainingHeldQuantity(int remainingHeldQuantity) {
        this.remainingHeldQuantity = remainingHeldQuantity;
    }

    public PartBackorderHoldStatus getStatus() {
        return status;
    }

    public void setStatus(PartBackorderHoldStatus status) {
        this.status = status;
    }

    public static class Builder {
        private UUID holdId;
        private UUID partId;
        private String partNumber;
        private int quantityReleased;
        private int remainingHeldQuantity;
        private PartBackorderHoldStatus status;

        public Builder holdId(UUID holdId) {
            this.holdId = holdId;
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

        public Builder quantityReleased(int quantityReleased) {
            this.quantityReleased = quantityReleased;
            return this;
        }

        public Builder remainingHeldQuantity(int remainingHeldQuantity) {
            this.remainingHeldQuantity = remainingHeldQuantity;
            return this;
        }

        public Builder status(PartBackorderHoldStatus status) {
            this.status = status;
            return this;
        }

        public PartBackorderHoldReleaseItemDTO build() {
            return new PartBackorderHoldReleaseItemDTO(holdId, partId, partNumber, quantityReleased, remainingHeldQuantity, status);
        }
    }
}
