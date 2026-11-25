package com.mekong.parts.dto.substitute;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.UUID;

/**
 * Payload yêu cầu thiết lập mã phụ tùng thay thế.
 */
public class PartSubstituteCreateRequestDTO {

    @NotNull(message = "substitutePartId không được để trống")
    private UUID substitutePartId;

    @Size(max = 128, message = "notes không được vượt quá 128 ký tự")
    private String notes;

    private Boolean bidirectional = false;

    public PartSubstituteCreateRequestDTO() {
    }

    public PartSubstituteCreateRequestDTO(UUID substitutePartId, String notes, Boolean bidirectional) {
        this.substitutePartId = substitutePartId;
        this.notes = notes;
        this.bidirectional = bidirectional != null ? bidirectional : false;
    }

    public static Builder builder() {
        return new Builder();
    }

    public UUID getSubstitutePartId() {
        return substitutePartId;
    }

    public void setSubstitutePartId(UUID substitutePartId) {
        this.substitutePartId = substitutePartId;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }

    public Boolean getBidirectional() {
        return bidirectional != null ? bidirectional : false;
    }

    public void setBidirectional(Boolean bidirectional) {
        this.bidirectional = bidirectional;
    }

    public static class Builder {
        private UUID substitutePartId;
        private String notes;
        private Boolean bidirectional = false;

        public Builder substitutePartId(UUID substitutePartId) {
            this.substitutePartId = substitutePartId;
            return this;
        }

        public Builder notes(String notes) {
            this.notes = notes;
            return this;
        }

        public Builder bidirectional(Boolean bidirectional) {
            this.bidirectional = bidirectional;
            return this;
        }

        public PartSubstituteCreateRequestDTO build() {
            return new PartSubstituteCreateRequestDTO(substitutePartId, notes, bidirectional);
        }
    }
}
