package com.mekong.parts.dto.po;

import java.util.UUID;

/**
 * DTO phản hồi chi tiết một dòng phụ tùng trong đơn mua hàng OEM.
 */
public class PartPurchaseOrderItemResponseDTO {

    private Integer poItemId;
    private UUID partId;
    private String partNumber;
    private String partName;
    private Integer quantityOrdered;
    private Integer quantityReceived;
    private Integer quantityPending;

    public PartPurchaseOrderItemResponseDTO() {
    }

    public PartPurchaseOrderItemResponseDTO(Integer poItemId, UUID partId, String partNumber, String partName,
                                           Integer quantityOrdered, Integer quantityReceived, Integer quantityPending) {
        this.poItemId = poItemId;
        this.partId = partId;
        this.partNumber = partNumber;
        this.partName = partName;
        this.quantityOrdered = quantityOrdered;
        this.quantityReceived = quantityReceived;
        this.quantityPending = quantityPending;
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

    public static class Builder {
        private Integer poItemId;
        private UUID partId;
        private String partNumber;
        private String partName;
        private Integer quantityOrdered;
        private Integer quantityReceived;
        private Integer quantityPending;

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

        public PartPurchaseOrderItemResponseDTO build() {
            return new PartPurchaseOrderItemResponseDTO(poItemId, partId, partNumber, partName,
                    quantityOrdered, quantityReceived, quantityPending);
        }
    }
}
