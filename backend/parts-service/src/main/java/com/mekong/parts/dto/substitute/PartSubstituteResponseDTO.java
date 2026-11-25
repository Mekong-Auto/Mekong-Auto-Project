package com.mekong.parts.dto.substitute;

import java.util.UUID;

/**
 * DTO kết quả thiết lập hoặc cập nhật quan hệ phụ tùng thay thế.
 */
public class PartSubstituteResponseDTO {

    private UUID partId;
    private String partNumber;
    private UUID substitutePartId;
    private String substitutePartNumber;
    private String notes;
    private boolean bidirectional;

    public PartSubstituteResponseDTO() {
    }

    public PartSubstituteResponseDTO(UUID partId, String partNumber, UUID substitutePartId,
                                     String substitutePartNumber, String notes, boolean bidirectional) {
        this.partId = partId;
        this.partNumber = partNumber;
        this.substitutePartId = substitutePartId;
        this.substitutePartNumber = substitutePartNumber;
        this.notes = notes;
        this.bidirectional = bidirectional;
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

    public UUID getSubstitutePartId() {
        return substitutePartId;
    }

    public void setSubstitutePartId(UUID substitutePartId) {
        this.substitutePartId = substitutePartId;
    }

    public String getSubstitutePartNumber() {
        return substitutePartNumber;
    }

    public void setSubstitutePartNumber(String substitutePartNumber) {
        this.substitutePartNumber = substitutePartNumber;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }

    public boolean isBidirectional() {
        return bidirectional;
    }

    public void setBidirectional(boolean bidirectional) {
        this.bidirectional = bidirectional;
    }

    public static class Builder {
        private UUID partId;
        private String partNumber;
        private UUID substitutePartId;
        private String substitutePartNumber;
        private String notes;
        private boolean bidirectional;

        public Builder partId(UUID partId) {
            this.partId = partId;
            return this;
        }

        public Builder partNumber(String partNumber) {
            this.partNumber = partNumber;
            return this;
        }

        public Builder substitutePartId(UUID substitutePartId) {
            this.substitutePartId = substitutePartId;
            return this;
        }

        public Builder substitutePartNumber(String substitutePartNumber) {
            this.substitutePartNumber = substitutePartNumber;
            return this;
        }

        public Builder notes(String notes) {
            this.notes = notes;
            return this;
        }

        public Builder bidirectional(boolean bidirectional) {
            this.bidirectional = bidirectional;
            return this;
        }

        public PartSubstituteResponseDTO build() {
            return new PartSubstituteResponseDTO(partId, partNumber, substitutePartId,
                    substitutePartNumber, notes, bidirectional);
        }
    }
}
