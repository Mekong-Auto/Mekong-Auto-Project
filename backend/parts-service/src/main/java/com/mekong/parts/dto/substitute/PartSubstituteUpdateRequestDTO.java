package com.mekong.parts.dto.substitute;

import jakarta.validation.constraints.Size;

/**
 * Payload yêu cầu cập nhật ghi chú của quan hệ phụ tùng thay thế.
 */
public class PartSubstituteUpdateRequestDTO {

    @Size(max = 128, message = "notes không được vượt quá 128 ký tự")
    private String notes;

    public PartSubstituteUpdateRequestDTO() {
    }

    public PartSubstituteUpdateRequestDTO(String notes) {
        this.notes = notes;
    }

    public static Builder builder() {
        return new Builder();
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }

    public static class Builder {
        private String notes;

        public Builder notes(String notes) {
            this.notes = notes;
            return this;
        }

        public PartSubstituteUpdateRequestDTO build() {
            return new PartSubstituteUpdateRequestDTO(notes);
        }
    }
}
