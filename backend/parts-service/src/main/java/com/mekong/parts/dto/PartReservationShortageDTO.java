package com.mekong.parts.dto;

import java.util.UUID;

/**
 * Thông tin chi tiết một phụ tùng bị thiếu khi kiểm tra All-or-Nothing.
 */
public class PartReservationShortageDTO {

    private UUID partId;
    private String partNumber;
    private String partName;
    private Integer quantityRequested;
    private Integer quantityAvailable;
    private Integer shortageQuantity;
    private String reason;

    public PartReservationShortageDTO() {
    }

    public PartReservationShortageDTO(UUID partId, String partNumber, String partName,
                                      Integer quantityRequested, Integer quantityAvailable,
                                      Integer shortageQuantity, String reason) {
        this.partId = partId;
        this.partNumber = partNumber;
        this.partName = partName;
        this.quantityRequested = quantityRequested;
        this.quantityAvailable = quantityAvailable;
        this.shortageQuantity = shortageQuantity;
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

    public Integer getShortageQuantity() {
        return shortageQuantity;
    }

    public void setShortageQuantity(Integer shortageQuantity) {
        this.shortageQuantity = shortageQuantity;
    }

    public String getReason() {
        return reason;
    }

    public void setReason(String reason) {
        this.reason = reason;
    }

    public static class Builder {
        private UUID partId;
        private String partNumber;
        private String partName;
        private Integer quantityRequested;
        private Integer quantityAvailable;
        private Integer shortageQuantity;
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

        public Builder quantityRequested(Integer quantityRequested) {
            this.quantityRequested = quantityRequested;
            return this;
        }

        public Builder quantityAvailable(Integer quantityAvailable) {
            this.quantityAvailable = quantityAvailable;
            return this;
        }

        public Builder shortageQuantity(Integer shortageQuantity) {
            this.shortageQuantity = shortageQuantity;
            return this;
        }

        public Builder reason(String reason) {
            this.reason = reason;
            return this;
        }

        public PartReservationShortageDTO build() {
            return new PartReservationShortageDTO(partId, partNumber, partName,
                    quantityRequested, quantityAvailable, shortageQuantity, reason);
        }
    }
}
