package com.mekong.parts.dto;

import java.util.Objects;
import java.util.UUID;

/**
 * DTO đại diện cho một mục đề xuất đặt hàng bổ sung tồn kho phụ tùng
 * phục vụ màn hình Kế hoạch mua hàng / Cảnh báo thiếu hụt phụ tùng.
 */
public class PartReorderSuggestionDTO {

    private UUID partId;
    private String partNumber;
    private String partName;
    private String unit;
    private PartCommercialStatus commercialStatus;
    private Integer quantityOnHand;
    private Integer quantityReserved;
    private Integer quantityAvailable;
    private Integer minSafetyStock;
    private Integer incomingQuantity;
    private Integer suggestedOrderQuantity;
    private String warehouseLocation;
    private String reason;

    public PartReorderSuggestionDTO() {
    }

    public PartReorderSuggestionDTO(UUID partId, String partNumber, String partName, String unit,
                                   PartCommercialStatus commercialStatus, Integer quantityOnHand,
                                   Integer quantityReserved, Integer quantityAvailable, Integer minSafetyStock,
                                   Integer incomingQuantity, Integer suggestedOrderQuantity,
                                   String warehouseLocation, String reason) {
        this.partId = partId;
        this.partNumber = partNumber;
        this.partName = partName;
        this.unit = unit;
        this.commercialStatus = commercialStatus;
        this.quantityOnHand = quantityOnHand;
        this.quantityReserved = quantityReserved;
        this.quantityAvailable = quantityAvailable;
        this.minSafetyStock = minSafetyStock;
        this.incomingQuantity = incomingQuantity;
        this.suggestedOrderQuantity = suggestedOrderQuantity;
        this.warehouseLocation = warehouseLocation;
        this.reason = reason;
    }

    public static Builder builder() {
        return new Builder();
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

    public PartCommercialStatus getCommercialStatus() {
        return commercialStatus;
    }

    public void setCommercialStatus(PartCommercialStatus commercialStatus) {
        this.commercialStatus = commercialStatus;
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

    public Integer getMinSafetyStock() {
        return minSafetyStock;
    }

    public void setMinSafetyStock(Integer minSafetyStock) {
        this.minSafetyStock = minSafetyStock;
    }

    public Integer getIncomingQuantity() {
        return incomingQuantity;
    }

    public void setIncomingQuantity(Integer incomingQuantity) {
        this.incomingQuantity = incomingQuantity;
    }

    public Integer getSuggestedOrderQuantity() {
        return suggestedOrderQuantity;
    }

    public void setSuggestedOrderQuantity(Integer suggestedOrderQuantity) {
        this.suggestedOrderQuantity = suggestedOrderQuantity;
    }

    public String getWarehouseLocation() {
        return warehouseLocation;
    }

    public void setWarehouseLocation(String warehouseLocation) {
        this.warehouseLocation = warehouseLocation;
    }

    public String getReason() {
        return reason;
    }

    public void setReason(String reason) {
        this.reason = reason;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || getClass() != o.getClass()) return false;
        PartReorderSuggestionDTO that = (PartReorderSuggestionDTO) o;
        return Objects.equals(partId, that.partId);
    }

    @Override
    public int hashCode() {
        return Objects.hash(partId);
    }

    public static class Builder {
        private UUID partId;
        private String partNumber;
        private String partName;
        private String unit;
        private PartCommercialStatus commercialStatus;
        private Integer quantityOnHand;
        private Integer quantityReserved;
        private Integer quantityAvailable;
        private Integer minSafetyStock;
        private Integer incomingQuantity;
        private Integer suggestedOrderQuantity;
        private String warehouseLocation;
        private String reason;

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

        public Builder commercialStatus(PartCommercialStatus commercialStatus) {
            this.commercialStatus = commercialStatus;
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

        public Builder minSafetyStock(Integer minSafetyStock) {
            this.minSafetyStock = minSafetyStock;
            return this;
        }

        public Builder incomingQuantity(Integer incomingQuantity) {
            this.incomingQuantity = incomingQuantity;
            return this;
        }

        public Builder suggestedOrderQuantity(Integer suggestedOrderQuantity) {
            this.suggestedOrderQuantity = suggestedOrderQuantity;
            return this;
        }

        public Builder warehouseLocation(String warehouseLocation) {
            this.warehouseLocation = warehouseLocation;
            return this;
        }

        public Builder reason(String reason) {
            this.reason = reason;
            return this;
        }

        public PartReorderSuggestionDTO build() {
            return new PartReorderSuggestionDTO(partId, partNumber, partName, unit,
                    commercialStatus, quantityOnHand, quantityReserved, quantityAvailable,
                    minSafetyStock, incomingQuantity, suggestedOrderQuantity,
                    warehouseLocation, reason);
        }
    }
}
