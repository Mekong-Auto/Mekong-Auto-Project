package com.mekong.parts.dto.po;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * DTO yêu cầu nhận hàng từ nhà máy OEM về kho đại lý 3S (Stock Replenishment Goods Receipt).
 * Hỗ trợ nhận từng phần (Partial Receive) hoặc nhận toàn phần (Full Receive), có Idempotency Retry qua requestId.
 */
public class PartPurchaseOrderReceiveRequestDTO {

    /**
     * Mã định danh duy nhất cho request nhận hàng, phục vụ Idempotency Retry an toàn.
     */
    private UUID requestId;

    /**
     * Mã chứng từ nhập kho hoặc số phiếu giao hàng của hãng OEM (Delivery Note / Invoice No).
     */
    private String referenceNumber;

    /**
     * Mã định danh nhân viên Thủ kho thực hiện thao tác nhận hàng.
     */
    private UUID performedBy;

    /**
     * Ghi chú bổ sung cho đợt nhận hàng (tình trạng bao bì, kiểm đếm linh kiện,...).
     */
    private String notes;

    /**
     * Danh sách các dòng phụ tùng nhận kho đợt này.
     */
    @NotEmpty(message = "Danh sách phụ tùng nhận kho không được để trống")
    @Valid
    private List<PartPurchaseOrderReceiveItemRequestDTO> items = new ArrayList<>();

    public PartPurchaseOrderReceiveRequestDTO() {
    }

    public PartPurchaseOrderReceiveRequestDTO(UUID requestId, String referenceNumber,
                                            UUID performedBy, String notes,
                                            List<PartPurchaseOrderReceiveItemRequestDTO> items) {
        this.requestId = requestId;
        this.referenceNumber = referenceNumber;
        this.performedBy = performedBy;
        this.notes = notes;
        this.items = items != null ? items : new ArrayList<>();
    }

    public static Builder builder() {
        return new Builder();
    }

    public UUID getRequestId() {
        return requestId;
    }

    public void setRequestId(UUID requestId) {
        this.requestId = requestId;
    }

    public String getReferenceNumber() {
        return referenceNumber;
    }

    public void setReferenceNumber(String referenceNumber) {
        this.referenceNumber = referenceNumber;
    }

    public UUID getPerformedBy() {
        return performedBy;
    }

    public void setPerformedBy(UUID performedBy) {
        this.performedBy = performedBy;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }

    public List<PartPurchaseOrderReceiveItemRequestDTO> getItems() {
        return items;
    }

    public void setItems(List<PartPurchaseOrderReceiveItemRequestDTO> items) {
        this.items = items != null ? items : new ArrayList<>();
    }

    public static class Builder {
        private UUID requestId;
        private String referenceNumber;
        private UUID performedBy;
        private String notes;
        private List<PartPurchaseOrderReceiveItemRequestDTO> items = new ArrayList<>();

        public Builder requestId(UUID requestId) {
            this.requestId = requestId;
            return this;
        }

        public Builder referenceNumber(String referenceNumber) {
            this.referenceNumber = referenceNumber;
            return this;
        }

        public Builder performedBy(UUID performedBy) {
            this.performedBy = performedBy;
            return this;
        }

        public Builder notes(String notes) {
            this.notes = notes;
            return this;
        }

        public Builder items(List<PartPurchaseOrderReceiveItemRequestDTO> items) {
            this.items = items != null ? items : new ArrayList<>();
            return this;
        }

        public PartPurchaseOrderReceiveRequestDTO build() {
            return new PartPurchaseOrderReceiveRequestDTO(requestId, referenceNumber, performedBy, notes, items);
        }
    }
}
