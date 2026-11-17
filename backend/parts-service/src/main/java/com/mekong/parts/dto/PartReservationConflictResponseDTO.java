package com.mekong.parts.dto;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * Payload chi tiết trả về khi request giữ chỗ bị từ chối do thiếu tồn kho (HTTP 409 CONFLICT).
 */
public class PartReservationConflictResponseDTO {

    private UUID jobCardId;
    private UUID quotationId;
    private Integer quotationVersion;
    private String conflictType;
    private List<PartReservationShortageDTO> shortages = new ArrayList<>();

    public PartReservationConflictResponseDTO() {
    }

    public PartReservationConflictResponseDTO(UUID jobCardId, UUID quotationId,
                                              Integer quotationVersion, String conflictType,
                                              List<PartReservationShortageDTO> shortages) {
        this.jobCardId = jobCardId;
        this.quotationId = quotationId;
        this.quotationVersion = quotationVersion;
        this.conflictType = conflictType;
        this.shortages = shortages;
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

    public UUID getQuotationId() {
        return quotationId;
    }

    public void setQuotationId(UUID quotationId) {
        this.quotationId = quotationId;
    }

    public Integer getQuotationVersion() {
        return quotationVersion;
    }

    public void setQuotationVersion(Integer quotationVersion) {
        this.quotationVersion = quotationVersion;
    }

    public String getConflictType() {
        return conflictType;
    }

    public void setConflictType(String conflictType) {
        this.conflictType = conflictType;
    }

    public List<PartReservationShortageDTO> getShortages() {
        return shortages;
    }

    public void setShortages(List<PartReservationShortageDTO> shortages) {
        this.shortages = shortages;
    }

    public static class Builder {
        private UUID jobCardId;
        private UUID quotationId;
        private Integer quotationVersion;
        private String conflictType;
        private List<PartReservationShortageDTO> shortages = new ArrayList<>();

        public Builder jobCardId(UUID jobCardId) {
            this.jobCardId = jobCardId;
            return this;
        }

        public Builder quotationId(UUID quotationId) {
            this.quotationId = quotationId;
            return this;
        }

        public Builder quotationVersion(Integer quotationVersion) {
            this.quotationVersion = quotationVersion;
            return this;
        }

        public Builder conflictType(String conflictType) {
            this.conflictType = conflictType;
            return this;
        }

        public Builder shortages(List<PartReservationShortageDTO> shortages) {
            this.shortages = shortages;
            return this;
        }

        public PartReservationConflictResponseDTO build() {
            return new PartReservationConflictResponseDTO(jobCardId, quotationId, quotationVersion, conflictType, shortages);
        }
    }
}
