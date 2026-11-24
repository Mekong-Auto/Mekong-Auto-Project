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
    private UUID customerId;
    private UUID warehouseStaffId;
    private BigDecimal totalAmount;
    private LocalDateTime createdAt;
    private String notes;
    private List<CounterSaleItemResponseDTO> items = new ArrayList<>();

    public CounterSaleResponseDTO() {
    }

    public CounterSaleResponseDTO(UUID saleId, String saleNumber, UUID customerId, UUID warehouseStaffId,
                                  BigDecimal totalAmount, LocalDateTime createdAt, String notes,
                                  List<CounterSaleItemResponseDTO> items) {
        this.saleId = saleId;
        this.saleNumber = saleNumber;
        this.customerId = customerId;
        this.warehouseStaffId = warehouseStaffId;
        this.totalAmount = totalAmount;
        this.createdAt = createdAt;
        this.notes = notes;
        this.items = items != null ? items : new ArrayList<>();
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

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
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
        private UUID customerId;
        private UUID warehouseStaffId;
        private BigDecimal totalAmount;
        private LocalDateTime createdAt;
        private String notes;
        private List<CounterSaleItemResponseDTO> items = new ArrayList<>();

        public Builder saleId(UUID saleId) {
            this.saleId = saleId;
            return this;
        }

        public Builder saleNumber(String saleNumber) {
            this.saleNumber = saleNumber;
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

        public Builder notes(String notes) {
            this.notes = notes;
            return this;
        }

        public Builder items(List<CounterSaleItemResponseDTO> items) {
            this.items = items;
            return this;
        }

        public CounterSaleResponseDTO build() {
            return new CounterSaleResponseDTO(saleId, saleNumber, customerId, warehouseStaffId, totalAmount, createdAt, notes, items);
        }
    }
}
