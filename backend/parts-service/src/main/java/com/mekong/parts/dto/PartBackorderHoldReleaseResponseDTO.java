package com.mekong.parts.dto;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

public class PartBackorderHoldReleaseResponseDTO {

    private UUID jobCardId;
    private String status; // 'RELEASED', 'ALREADY_RELEASED'
    private int totalQuantityReleased;
    private LocalDateTime releasedAt;
    private String reason;
    private String notes;
    private List<PartBackorderHoldReleaseItemDTO> items;

    public PartBackorderHoldReleaseResponseDTO() {
    }

    public PartBackorderHoldReleaseResponseDTO(UUID jobCardId, String status, int totalQuantityReleased,
                                              LocalDateTime releasedAt, String reason, String notes,
                                              List<PartBackorderHoldReleaseItemDTO> items) {
        this.jobCardId = jobCardId;
        this.status = status;
        this.totalQuantityReleased = totalQuantityReleased;
        this.releasedAt = releasedAt;
        this.reason = reason;
        this.notes = notes;
        this.items = items;
    }

    public static Builder builder() {
        return new Builder();
    }

    public UUID getJobCardId() {
        return jobCardId;
    }

    public void setJobCardId(UUID jobCardId) {
        this.jobCardId = jobCardId;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public int getTotalQuantityReleased() {
        return totalQuantityReleased;
    }

    public void setTotalQuantityReleased(int totalQuantityReleased) {
        this.totalQuantityReleased = totalQuantityReleased;
    }

    public LocalDateTime getReleasedAt() {
        return releasedAt;
    }

    public void setReleasedAt(LocalDateTime releasedAt) {
        this.releasedAt = releasedAt;
    }

    public String getReason() {
        return reason;
    }

    public void setReason(String reason) {
        this.reason = reason;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }

    public List<PartBackorderHoldReleaseItemDTO> getItems() {
        return items;
    }

    public void setItems(List<PartBackorderHoldReleaseItemDTO> items) {
        this.items = items;
    }

    public static class Builder {
        private UUID jobCardId;
        private String status;
        private int totalQuantityReleased;
        private LocalDateTime releasedAt;
        private String reason;
        private String notes;
        private List<PartBackorderHoldReleaseItemDTO> items;

        public Builder jobCardId(UUID jobCardId) {
            this.jobCardId = jobCardId;
            return this;
        }

        public Builder status(String status) {
            this.status = status;
            return this;
        }

        public Builder totalQuantityReleased(int totalQuantityReleased) {
            this.totalQuantityReleased = totalQuantityReleased;
            return this;
        }

        public Builder releasedAt(LocalDateTime releasedAt) {
            this.releasedAt = releasedAt;
            return this;
        }

        public Builder reason(String reason) {
            this.reason = reason;
            return this;
        }

        public Builder notes(String notes) {
            this.notes = notes;
            return this;
        }

        public Builder items(List<PartBackorderHoldReleaseItemDTO> items) {
            this.items = items;
            return this;
        }

        public PartBackorderHoldReleaseResponseDTO build() {
            return new PartBackorderHoldReleaseResponseDTO(jobCardId, status, totalQuantityReleased, releasedAt, reason, notes, items);
        }
    }
}
