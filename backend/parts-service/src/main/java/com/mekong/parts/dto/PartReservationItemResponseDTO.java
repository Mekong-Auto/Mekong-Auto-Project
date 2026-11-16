package com.mekong.parts.dto;

import java.util.UUID;

/**
 * DTO chi tiết kết quả giữ chỗ từng dòng phụ tùng.
 */
public class PartReservationItemResponseDTO {

    private UUID itemId;
    private UUID partId;
    private String partNumber;
    private String partName;
    private String unit;
    private Integer quantityReserved;
    private Integer quantityOnHand;
    private Integer quantityReservedTotal;
    private Integer quantityAvailable;

    public PartReservationItemResponseDTO() {
    }

    public PartReservationItemResponseDTO(UUID itemId, UUID partId, String partNumber, String partName,
                                          String unit, Integer quantityReserved, Integer quantityOnHand,
                                          Integer quantityReservedTotal, Integer quantityAvailable) {
        this.itemId = itemId;
        this.partId = partId;
        this.partNumber = partNumber;
        this.partName = partName;
        this.unit = unit;
        this.quantityReserved = quantityReserved;
        this.quantityOnHand = quantityOnHand;
        this.quantityReservedTotal = quantityReservedTotal;
        this.quantityAvailable = quantityAvailable;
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

    public Integer getQuantityReserved() {
        return quantityReserved;
    }

    public void setQuantityReserved(Integer quantityReserved) {
        this.quantityReserved = quantityReserved;
    }

    public Integer getQuantityOnHand() {
        return quantityOnHand;
    }

    public void setQuantityOnHand(Integer quantityOnHand) {
        this.quantityOnHand = quantityOnHand;
    }

    public Integer getQuantityReservedTotal() {
        return quantityReservedTotal;
    }

    public void setQuantityReservedTotal(Integer quantityReservedTotal) {
        this.quantityReservedTotal = quantityReservedTotal;
    }

    public Integer getQuantityAvailable() {
        return quantityAvailable;
    }

    public void setQuantityAvailable(Integer quantityAvailable) {
        this.quantityAvailable = quantityAvailable;
    }

    public static class Builder {
        private UUID itemId;
        private UUID partId;
        private String partNumber;
        private String partName;
        private String unit;
        private Integer quantityReserved;
        private Integer quantityOnHand;
        private Integer quantityReservedTotal;
        private Integer quantityAvailable;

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

        public Builder quantityReserved(Integer quantityReserved) {
            this.quantityReserved = quantityReserved;
            return this;
        }

        public Builder quantityOnHand(Integer quantityOnHand) {
            this.quantityOnHand = quantityOnHand;
            return this;
        }

        public Builder quantityReservedTotal(Integer quantityReservedTotal) {
            this.quantityReservedTotal = quantityReservedTotal;
            return this;
        }

        public Builder quantityAvailable(Integer quantityAvailable) {
            this.quantityAvailable = quantityAvailable;
            return this;
        }

        public PartReservationItemResponseDTO build() {
            return new PartReservationItemResponseDTO(itemId, partId, partNumber, partName,
                    unit, quantityReserved, quantityOnHand, quantityReservedTotal, quantityAvailable);
        }
    }
}
