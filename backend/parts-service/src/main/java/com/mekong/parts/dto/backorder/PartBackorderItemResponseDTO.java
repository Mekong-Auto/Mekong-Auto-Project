package com.mekong.parts.dto.backorder;

import java.util.UUID;

/**
 * DTO chi tiết một dòng phụ tùng trong đơn đặt hàng bù.
 */
public class PartBackorderItemResponseDTO {

    private Integer poItemId;
    private UUID partId;
    private String partNumber;
    private String partName;
    private Integer quantityOrdered;
    private Integer quantityReceived;
    private Integer quantityPending;
    private UUID targetJobCardId;
    private UUID targetPartRequestId;

    public PartBackorderItemResponseDTO() {
    }

    public PartBackorderItemResponseDTO(Integer poItemId, UUID partId, String partNumber,
                                        String partName, Integer quantityOrdered,
                                        Integer quantityReceived, Integer quantityPending,
                                        UUID targetJobCardId, UUID targetPartRequestId) {
        this.poItemId = poItemId;
        this.partId = partId;
        this.partNumber = partNumber;
        this.partName = partName;
        this.quantityOrdered = quantityOrdered;
        this.quantityReceived = quantityReceived;
        this.quantityPending = quantityPending;
        this.targetJobCardId = targetJobCardId;
        this.targetPartRequestId = targetPartRequestId;
    }

    public static Builder builder() {
        return new Builder();
    }

    public Integer getPoItemId() {
        return poItemId;
    }

    public void setPoItemId(Integer poItemId) {
        this.poItemId = poItemId;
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

    public Integer getQuantityOrdered() {
        return quantityOrdered;
    }

    public void setQuantityOrdered(Integer quantityOrdered) {
        this.quantityOrdered = quantityOrdered;
    }

    public Integer getQuantityReceived() {
        return quantityReceived;
    }

    public void setQuantityReceived(Integer quantityReceived) {
        this.quantityReceived = quantityReceived;
    }

    public Integer getQuantityPending() {
        return quantityPending;
    }

    public void setQuantityPending(Integer quantityPending) {
        this.quantityPending = quantityPending;
    }

    public UUID getTargetJobCardId() {
        return targetJobCardId;
    }

    public void setTargetJobCardId(UUID targetJobCardId) {
        this.targetJobCardId = targetJobCardId;
    }

    public UUID getTargetPartRequestId() {
        return targetPartRequestId;
    }

    public void setTargetPartRequestId(UUID targetPartRequestId) {
        this.targetPartRequestId = targetPartRequestId;
    }

    public static class Builder {
        private Integer poItemId;
        private UUID partId;
        private String partNumber;
        private String partName;
        private Integer quantityOrdered;
        private Integer quantityReceived;
        private Integer quantityPending;
        private UUID targetJobCardId;
        private UUID targetPartRequestId;

        public Builder poItemId(Integer poItemId) {
            this.poItemId = poItemId;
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

        public Builder quantityOrdered(Integer quantityOrdered) {
            this.quantityOrdered = quantityOrdered;
            return this;
        }

        public Builder quantityReceived(Integer quantityReceived) {
            this.quantityReceived = quantityReceived;
            return this;
        }

        public Builder quantityPending(Integer quantityPending) {
            this.quantityPending = quantityPending;
            return this;
        }

        public Builder targetJobCardId(UUID targetJobCardId) {
            this.targetJobCardId = targetJobCardId;
            return this;
        }

        public Builder targetPartRequestId(UUID targetPartRequestId) {
            this.targetPartRequestId = targetPartRequestId;
            return this;
        }

        public PartBackorderItemResponseDTO build() {
            return new PartBackorderItemResponseDTO(poItemId, partId, partNumber, partName,
                    quantityOrdered, quantityReceived, quantityPending, targetJobCardId, targetPartRequestId);
        }
    }
}
