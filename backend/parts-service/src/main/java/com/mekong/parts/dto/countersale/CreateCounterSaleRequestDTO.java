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
 * Lưu ý: Bảng public.part_counter_sales không có cột notes, do đó trường notes không nằm trong API contract chính thức.
 */
public class CreateCounterSaleRequestDTO {

    /**
     * Mã định danh yêu cầu phía client để bảo đảm tính Idempotency (Chống tạo phiếu trùng lặp).
     */
    @Size(max = 128, message = "requestId không được vượt quá 128 ký tự")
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
     * Danh sách các phụ tùng cần bán tại quầy (Không được rỗng).
     */
    @NotEmpty(message = "Danh sách phụ tùng không được rỗng")
    @Valid
    private List<CounterSaleItemRequestDTO> items = new ArrayList<>();

    public CreateCounterSaleRequestDTO() {
    }

    public CreateCounterSaleRequestDTO(String requestId, UUID customerId, UUID warehouseStaffId,
                                      List<CounterSaleItemRequestDTO> items) {
        this.requestId = requestId;
        this.customerId = customerId;
        this.warehouseStaffId = warehouseStaffId;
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

        public Builder items(List<CounterSaleItemRequestDTO> items) {
            this.items = items;
            return this;
        }

        public CreateCounterSaleRequestDTO build() {
            return new CreateCounterSaleRequestDTO(requestId, customerId, warehouseStaffId, items);
        }
    }
}
