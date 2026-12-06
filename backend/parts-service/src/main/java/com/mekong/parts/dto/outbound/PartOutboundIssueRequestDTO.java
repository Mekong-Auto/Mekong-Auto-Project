package com.mekong.parts.dto.outbound;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;
import java.util.UUID;

/**
 * DTO yêu cầu xuất phụ tùng thực tế từ kho cho thợ sửa chữa (Job Card Physical Outbound Issue).
 */
public class PartOutboundIssueRequestDTO {

    @NotNull(message = "quotationId không được để trống")
    private UUID quotationId;

    @NotNull(message = "quotationVersion không được để trống")
    @Min(value = 1, message = "quotationVersion phải là số nguyên dương >= 1")
    private Integer quotationVersion;

    @NotNull(message = "requestId không được để trống (khóa Idempotency chống xuất trùng)")
    private UUID requestId;

    @NotEmpty(message = "Danh sách phụ tùng cần xuất kho không được để trống")
    @Valid
    private List<PartOutboundIssueItemRequestDTO> items;

    @Size(max = 255, message = "Ghi chú không được vượt quá 255 ký tự")
    private String notes;

    /**
     * ID người thực hiện xuất kho (kỹ thuật viên / thủ kho).
     * LƯU Ý BẢO MẬT: Phân hệ hiện tại chưa tích hợp Spring Security JWT.
     * Trường này tạm thời nhận trực tiếp từ Caller/Payload và chưa được xác thực qua SecurityContext/JWT.
     * Khi hệ thống triển khai Gateway Authentication / JWT context, trường này sẽ được trích xuất tự động.
     */
    private UUID performedBy;

    public PartOutboundIssueRequestDTO() {
    }

    public PartOutboundIssueRequestDTO(UUID quotationId, Integer quotationVersion, UUID requestId,
                                       List<PartOutboundIssueItemRequestDTO> items, String notes, UUID performedBy) {
        this.quotationId = quotationId;
        this.quotationVersion = quotationVersion;
        this.requestId = requestId;
        this.items = items;
        this.notes = notes;
        this.performedBy = performedBy;
    }

    public static Builder builder() {
        return new Builder();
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

    public UUID getRequestId() {
        return requestId;
    }

    public void setRequestId(UUID requestId) {
        this.requestId = requestId;
    }

    public List<PartOutboundIssueItemRequestDTO> getItems() {
        return items;
    }

    public void setItems(List<PartOutboundIssueItemRequestDTO> items) {
        this.items = items;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }

    public UUID getPerformedBy() {
        return performedBy;
    }

    public void setPerformedBy(UUID performedBy) {
        this.performedBy = performedBy;
    }

    public static class Builder {
        private UUID quotationId;
        private Integer quotationVersion;
        private UUID requestId;
        private List<PartOutboundIssueItemRequestDTO> items;
        private String notes;
        private UUID performedBy;

        public Builder quotationId(UUID quotationId) {
            this.quotationId = quotationId;
            return this;
        }

        public Builder quotationVersion(Integer quotationVersion) {
            this.quotationVersion = quotationVersion;
            return this;
        }

        public Builder requestId(UUID requestId) {
            this.requestId = requestId;
            return this;
        }

        public Builder items(List<PartOutboundIssueItemRequestDTO> items) {
            this.items = items;
            return this;
        }

        public Builder notes(String notes) {
            this.notes = notes;
            return this;
        }

        public Builder performedBy(UUID performedBy) {
            this.performedBy = performedBy;
            return this;
        }

        public PartOutboundIssueRequestDTO build() {
            return new PartOutboundIssueRequestDTO(quotationId, quotationVersion, requestId, items, notes, performedBy);
        }
    }
}
