package com.mekong.parts.dto.countersale;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * Response DTO chi tiết của một phiếu bán lẻ phụ tùng tại quầy.
 */
public class CounterSaleResponseDTO {

    private UUID saleId;
    private String saleNumber;
    private String requestId;
    private UUID customerId;
    private UUID warehouseStaffId;
    private BigDecimal totalAmount;
    private LocalDateTime createdAt;
    private List<CounterSaleItemResponseDTO> items = new ArrayList<>();

    public CounterSaleResponseDTO() {
    }

    public CounterSaleResponseDTO(UUID saleId, String saleNumber, String requestId, UUID customerId, UUID warehouseStaffId,
                                  BigDecimal totalAmount, LocalDateTime createdAt,
                                  List<CounterSaleItemResponseDTO> items) {
        this.saleId = saleId;
        this.saleNumber = saleNumber;
        this.requestId = requestId;
        this.customerId = customerId;
        this.warehouseStaffId = warehouseStaffId;
        this.totalAmount = totalAmount;
        this.createdAt = createdAt;
        this.items = items != null ? items : new ArrayList<>();
    }

    public CounterSaleResponseDTO(UUID saleId, String saleNumber, UUID customerId, UUID warehouseStaffId,
                                  BigDecimal totalAmount, LocalDateTime createdAt,
                                  List<CounterSaleItemResponseDTO> items) {
        this(saleId, saleNumber, null, customerId, warehouseStaffId, totalAmount, createdAt, items);
    }

    public static Builder builder() {
        return new Builder();
    }

    public UUID getSaleId() {
        return saleId;
    }

    public void setSaleId(UUID saleId) {
        this.saleId = saleId;
    }

    public String getSaleNumber() {
        return saleNumber;
    }

    public void setSaleNumber(String saleNumber) {
        this.saleNumber = saleNumber;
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

    public BigDecimal getTotalAmount() {
        return totalAmount;
    }

    public void setTotalAmount(BigDecimal totalAmount) {
        this.totalAmount = totalAmount;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public List<CounterSaleItemResponseDTO> getItems() {
        return items;
    }

    public void setItems(List<CounterSaleItemResponseDTO> items) {
        this.items = items;
    }

    public static class Builder {
        private UUID saleId;
        private String saleNumber;
        private String requestId;
        private UUID customerId;
        private UUID warehouseStaffId;
        private BigDecimal totalAmount;
        private LocalDateTime createdAt;
        private List<CounterSaleItemResponseDTO> items = new ArrayList<>();

        public Builder saleId(UUID saleId) {
            this.saleId = saleId;
            return this;
        }

        public Builder saleNumber(String saleNumber) {
            this.saleNumber = saleNumber;
            return this;
        }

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

        public Builder totalAmount(BigDecimal totalAmount) {
            this.totalAmount = totalAmount;
            return this;
        }

        public Builder createdAt(LocalDateTime createdAt) {
            this.createdAt = createdAt;
            return this;
        }

        public Builder items(List<CounterSaleItemResponseDTO> items) {
            this.items = items;
            return this;
        }

        public CounterSaleResponseDTO build() {
            return new CounterSaleResponseDTO(saleId, saleNumber, requestId, customerId, warehouseStaffId, totalAmount, createdAt, items);
        }
    }
}
