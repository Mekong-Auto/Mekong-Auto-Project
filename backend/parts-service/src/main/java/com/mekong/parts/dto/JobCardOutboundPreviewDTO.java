package com.mekong.parts.dto;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * DTO tổng quan kết quả xem trước cấp phát phụ tùng cho Lệnh sửa chữa (Job Card Outbound Preview).
 */
public class JobCardOutboundPreviewDTO {

    private UUID jobCardId;
    private int totalItems;
    private int eligibleItemsCount;
    private int sufficientItemsCount;
    private int insufficientItemsCount;
    private int completedItemsCount;
    private boolean allSufficient;
    private boolean canProceedToIssue;
    private List<JobCardPartPreviewItemDTO> items = new ArrayList<>();
    private LocalDateTime previewAt;
    private String note;

    public JobCardOutboundPreviewDTO() {
    }

    public JobCardOutboundPreviewDTO(UUID jobCardId, int totalItems, int eligibleItemsCount,
                                     int sufficientItemsCount, int insufficientItemsCount,
                                     int completedItemsCount, boolean allSufficient,
                                     boolean canProceedToIssue, List<JobCardPartPreviewItemDTO> items,
                                     LocalDateTime previewAt, String note) {
        this.jobCardId = jobCardId;
        this.totalItems = totalItems;
        this.eligibleItemsCount = eligibleItemsCount;
        this.sufficientItemsCount = sufficientItemsCount;
        this.insufficientItemsCount = insufficientItemsCount;
        this.completedItemsCount = completedItemsCount;
        this.allSufficient = allSufficient;
        this.canProceedToIssue = canProceedToIssue;
        this.items = items != null ? items : new ArrayList<>();
        this.previewAt = previewAt;
        this.note = note;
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

    public int getTotalItems() {
        return totalItems;
    }

    public void setTotalItems(int totalItems) {
        this.totalItems = totalItems;
    }

    public int getEligibleItemsCount() {
        return eligibleItemsCount;
    }

    public void setEligibleItemsCount(int eligibleItemsCount) {
        this.eligibleItemsCount = eligibleItemsCount;
    }

    public int getSufficientItemsCount() {
        return sufficientItemsCount;
    }

    public void setSufficientItemsCount(int sufficientItemsCount) {
        this.sufficientItemsCount = sufficientItemsCount;
    }

    public int getInsufficientItemsCount() {
        return insufficientItemsCount;
    }

    public void setInsufficientItemsCount(int insufficientItemsCount) {
        this.insufficientItemsCount = insufficientItemsCount;
    }

    public int getCompletedItemsCount() {
        return completedItemsCount;
    }

    public void setCompletedItemsCount(int completedItemsCount) {
        this.completedItemsCount = completedItemsCount;
    }

    public boolean isAllSufficient() {
        return allSufficient;
    }

    public void setAllSufficient(boolean allSufficient) {
        this.allSufficient = allSufficient;
    }

    public boolean isCanProceedToIssue() {
        return canProceedToIssue;
    }

    public void setCanProceedToIssue(boolean canProceedToIssue) {
        this.canProceedToIssue = canProceedToIssue;
    }

    public List<JobCardPartPreviewItemDTO> getItems() {
        return items;
    }

    public void setItems(List<JobCardPartPreviewItemDTO> items) {
        this.items = items != null ? items : new ArrayList<>();
    }

    public LocalDateTime getPreviewAt() {
        return previewAt;
    }

    public void setPreviewAt(LocalDateTime previewAt) {
        this.previewAt = previewAt;
    }

    public String getNote() {
        return note;
    }

    public void setNote(String note) {
        this.note = note;
    }

    public static class Builder {
        private UUID jobCardId;
        private int totalItems;
        private int eligibleItemsCount;
        private int sufficientItemsCount;
        private int insufficientItemsCount;
        private int completedItemsCount;
        private boolean allSufficient;
        private boolean canProceedToIssue;
        private List<JobCardPartPreviewItemDTO> items = new ArrayList<>();
        private LocalDateTime previewAt;
        private String note;

        public Builder jobCardId(UUID jobCardId) {
            this.jobCardId = jobCardId;
            return this;
        }

        public Builder totalItems(int totalItems) {
            this.totalItems = totalItems;
            return this;
        }

        public Builder eligibleItemsCount(int eligibleItemsCount) {
            this.eligibleItemsCount = eligibleItemsCount;
            return this;
        }

        public Builder sufficientItemsCount(int sufficientItemsCount) {
            this.sufficientItemsCount = sufficientItemsCount;
            return this;
        }

        public Builder insufficientItemsCount(int insufficientItemsCount) {
            this.insufficientItemsCount = insufficientItemsCount;
            return this;
        }

        public Builder completedItemsCount(int completedItemsCount) {
            this.completedItemsCount = completedItemsCount;
            return this;
        }

        public Builder allSufficient(boolean allSufficient) {
            this.allSufficient = allSufficient;
            return this;
        }

        public Builder canProceedToIssue(boolean canProceedToIssue) {
            this.canProceedToIssue = canProceedToIssue;
            return this;
        }

        public Builder items(List<JobCardPartPreviewItemDTO> items) {
            this.items = items != null ? items : new ArrayList<>();
            return this;
        }

        public Builder previewAt(LocalDateTime previewAt) {
            this.previewAt = previewAt;
            return this;
        }

        public Builder note(String note) {
            this.note = note;
            return this;
        }

        public JobCardOutboundPreviewDTO build() {
            return new JobCardOutboundPreviewDTO(jobCardId, totalItems, eligibleItemsCount,
                    sufficientItemsCount, insufficientItemsCount, completedItemsCount,
                    allSufficient, canProceedToIssue, items, previewAt, note);
        }
    }
}
