package com.mekong.parts.dto.countersale;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

/**
 * DTO tóm tắt phiếu bán lẻ dùng cho danh sách và phân trang lịch sử bán hàng.
 */
public class CounterSaleSummaryResponseDTO {

    private UUID saleId;
    private String saleNumber;
    private UUID customerId;
    private UUID warehouseStaffId;
    private BigDecimal totalAmount;
    private Integer totalItemCount;
    private LocalDateTime createdAt;

    public CounterSaleSummaryResponseDTO() {
    }

    public CounterSaleSummaryResponseDTO(UUID saleId, String saleNumber, UUID customerId,
                                         UUID warehouseStaffId, BigDecimal totalAmount,
                                         Integer totalItemCount, LocalDateTime createdAt) {
        this.saleId = saleId;
        this.saleNumber = saleNumber;
        this.customerId = customerId;
        this.warehouseStaffId = warehouseStaffId;
        this.totalAmount = totalAmount;
        this.totalItemCount = totalItemCount;
        this.createdAt = createdAt;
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

    public Integer getTotalItemCount() {
        return totalItemCount;
    }

    public void setTotalItemCount(Integer totalItemCount) {
        this.totalItemCount = totalItemCount;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public static class Builder {
        private UUID saleId;
        private String saleNumber;
        private UUID customerId;
        private UUID warehouseStaffId;
        private BigDecimal totalAmount;
        private Integer totalItemCount;
        private LocalDateTime createdAt;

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

        public Builder totalItemCount(Integer totalItemCount) {
            this.totalItemCount = totalItemCount;
            return this;
        }

        public Builder createdAt(LocalDateTime createdAt) {
            this.createdAt = createdAt;
            return this;
        }

        public CounterSaleSummaryResponseDTO build() {
            return new CounterSaleSummaryResponseDTO(saleId, saleNumber, customerId, warehouseStaffId, totalAmount, totalItemCount, createdAt);
        }
    }
}
