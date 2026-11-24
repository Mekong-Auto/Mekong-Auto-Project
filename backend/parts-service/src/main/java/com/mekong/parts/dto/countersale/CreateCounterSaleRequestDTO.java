package com.mekong.parts.dto.countersale;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * Payload yêu cầu tạo mới và xác nhận xuất kho phiếu bán lẻ phụ tùng tại quầy (POS Counter Sale).
 */
public class CreateCounterSaleRequestDTO {

    /**
     * Mã định danh yêu cầu phía client để bảo đảm tính Idempotency (Chống tạo phiếu trùng lặp).
     */
    private String requestId;

    /**
     * Mã khách hàng (Tùy chọn: NULL cho khách vãng lai mua lẻ tại quầy).
     */
    private UUID customerId;

    /**
     * Mã nhân viên kho/quầy thực hiện giao dịch (Bắt buộc).
     */
    @NotNull(message = "warehouseStaffId không được để trống")
    private UUID warehouseStaffId;

    /**
     * Ghi chú cho phiếu bán lẻ (Tùy chọn).
     */
    @Size(max = 255, message = "Ghi chú không được vượt quá 255 ký tự")
    private String notes;

    /**
     * Danh sách các phụ tùng cần bán tại quầy (Không được rỗng).
     */
    @NotEmpty(message = "Danh sách phụ tùng không được rỗng")
    @Valid
    private List<CounterSaleItemRequestDTO> items = new ArrayList<>();

    public CreateCounterSaleRequestDTO() {
    }

    public CreateCounterSaleRequestDTO(String requestId, UUID customerId, UUID warehouseStaffId,
                                      String notes, List<CounterSaleItemRequestDTO> items) {
        this.requestId = requestId;
        this.customerId = customerId;
        this.warehouseStaffId = warehouseStaffId;
        this.notes = notes;
        this.items = items != null ? items : new ArrayList<>();
    }

    public static Builder builder() {
        return new Builder();
    }

    public String getRequestId() {
        return requestId;
    }

    public void setRequestId(String requestId) {
        this.requestId = requestId;
    }

    public UUID getCustomerId() {
        return customerId;
    }

    public void setCustomerId(UUID customerId) {
        this.customerId = customerId;
    }

    public UUID getWarehouseStaffId() {
        return warehouseStaffId;
    }

    public void setWarehouseStaffId(UUID warehouseStaffId) {
        this.warehouseStaffId = warehouseStaffId;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }

    public List<CounterSaleItemRequestDTO> getItems() {
        return items;
    }

    public void setItems(List<CounterSaleItemRequestDTO> items) {
        this.items = items;
    }

    public static class Builder {
        private String requestId;
        private UUID customerId;
        private UUID warehouseStaffId;
        private String notes;
        private List<CounterSaleItemRequestDTO> items = new ArrayList<>();

        public Builder requestId(String requestId) {
            this.requestId = requestId;
            return this;
        }

        public Builder customerId(UUID customerId) {
            this.customerId = customerId;
            return this;
        }

        public Builder warehouseStaffId(UUID warehouseStaffId) {
            this.warehouseStaffId = warehouseStaffId;
            return this;
        }

        public Builder notes(String notes) {
            this.notes = notes;
            return this;
        }

        public Builder items(List<CounterSaleItemRequestDTO> items) {
            this.items = items;
            return this;
        }

        public CreateCounterSaleRequestDTO build() {
            return new CreateCounterSaleRequestDTO(requestId, customerId, warehouseStaffId, notes, items);
        }
    }
}
