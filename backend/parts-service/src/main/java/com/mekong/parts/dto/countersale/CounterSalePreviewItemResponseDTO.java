package com.mekong.parts.dto.countersale;

import java.math.BigDecimal;
import java.util.UUID;

/**
 * Thông tin xem trước của từng dòng phụ tùng khi preview giỏ hàng POS.
 */
public class CounterSalePreviewItemResponseDTO {

    private UUID partId;
    private String partNumber;
    private String partName;
    private String unit;
    private Integer quantityRequested;
    private Integer quantityAvailable;
    private BigDecimal unitPrice;
    private BigDecimal totalPrice;
    private boolean available;
    private Integer shortageQuantity;

    public CounterSalePreviewItemResponseDTO() {
    }

    public CounterSalePreviewItemResponseDTO(UUID partId, String partNumber, String partName, String unit,
                                            Integer quantityRequested, Integer quantityAvailable,
                                            BigDecimal unitPrice, BigDecimal totalPrice,
                                            boolean available, Integer shortageQuantity) {
        this.partId = partId;
        this.partNumber = partNumber;
        this.partName = partName;
        this.unit = unit;
        this.quantityRequested = quantityRequested;
        this.quantityAvailable = quantityAvailable;
        this.unitPrice = unitPrice;
        this.totalPrice = totalPrice;
        this.available = available;
        this.shortageQuantity = shortageQuantity;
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

    public Integer getQuantityRequested() {
        return quantityRequested;
    }

    public void setQuantityRequested(Integer quantityRequested) {
        this.quantityRequested = quantityRequested;
    }

    public Integer getQuantityAvailable() {
        return quantityAvailable;
    }

    public void setQuantityAvailable(Integer quantityAvailable) {
        this.quantityAvailable = quantityAvailable;
    }

    public BigDecimal getUnitPrice() {
        return unitPrice;
    }

    public void setUnitPrice(BigDecimal unitPrice) {
        this.unitPrice = unitPrice;
    }

    public BigDecimal getTotalPrice() {
        return totalPrice;
    }

    public void setTotalPrice(BigDecimal totalPrice) {
        this.totalPrice = totalPrice;
    }

    public boolean isAvailable() {
        return available;
    }

    public void setAvailable(boolean available) {
        this.available = available;
    }

    public Integer getShortageQuantity() {
        return shortageQuantity;
    }

    public void setShortageQuantity(Integer shortageQuantity) {
        this.shortageQuantity = shortageQuantity;
    }

    public static class Builder {
        private UUID partId;
        private String partNumber;
        private String partName;
        private String unit;
        private Integer quantityRequested;
        private Integer quantityAvailable;
        private BigDecimal unitPrice;
        private BigDecimal totalPrice;
        private boolean available;
        private Integer shortageQuantity;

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

        public Builder quantityAvailable(Integer quantityAvailable) {
            this.quantityAvailable = quantityAvailable;
            return this;
        }

        public Builder unitPrice(BigDecimal unitPrice) {
            this.unitPrice = unitPrice;
            return this;
        }

        public Builder totalPrice(BigDecimal totalPrice) {
            this.totalPrice = totalPrice;
            return this;
        }

        public Builder available(boolean available) {
            this.available = available;
            return this;
        }

        public Builder shortageQuantity(Integer shortageQuantity) {
            this.shortageQuantity = shortageQuantity;
            return this;
        }

        public CounterSalePreviewItemResponseDTO build() {
            return new CounterSalePreviewItemResponseDTO(partId, partNumber, partName, unit, quantityRequested,
                    quantityAvailable, unitPrice, totalPrice, available, shortageQuantity);
        }
    }
}
