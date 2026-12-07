package com.mekong.parts.dto.customerorder;

import com.mekong.parts.entity.PartCustomerOrder;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.UUID;

public class CustomerPartOrderResponseDTO {

    private UUID orderId;
    private String orderNumber;
    private UUID customerId;
    private UUID partId;
    private String partNumber;
    private String partName;
    private BigDecimal unitPrice;
    private Integer quantity;
    private BigDecimal totalAmount;
    private CustomerPartOrderType orderType;
    private String contactName;
    private String contactPhone;
    private String vehicleInfo;
    private LocalDate appointmentDate;
    private String notes;
    private CustomerPartOrderStatus status;
    private String cancelReason;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    public static CustomerPartOrderResponseDTO from(PartCustomerOrder entity) {
        CustomerPartOrderResponseDTO dto = new CustomerPartOrderResponseDTO();
        dto.orderId = entity.getOrderId();
        dto.orderNumber = entity.getOrderNumber();
        dto.customerId = entity.getCustomerId();
        dto.partId = entity.getPartId();
        dto.partNumber = entity.getPartNumber();
        dto.partName = entity.getPartName();
        dto.unitPrice = entity.getUnitPrice();
        dto.quantity = entity.getQuantity();
        dto.totalAmount = entity.getUnitPrice().multiply(BigDecimal.valueOf(entity.getQuantity()));
        dto.orderType = entity.getOrderType();
        dto.contactName = entity.getContactName();
        dto.contactPhone = entity.getContactPhone();
        dto.vehicleInfo = entity.getVehicleInfo();
        dto.appointmentDate = entity.getAppointmentDate();
        dto.notes = entity.getNotes();
        dto.status = entity.getStatus();
        dto.cancelReason = entity.getCancelReason();
        dto.createdAt = entity.getCreatedAt();
        dto.updatedAt = entity.getUpdatedAt();
        return dto;
    }

    public UUID getOrderId() {
        return orderId;
    }

    public void setOrderId(UUID orderId) {
        this.orderId = orderId;
    }

    public String getOrderNumber() {
        return orderNumber;
    }

    public void setOrderNumber(String orderNumber) {
        this.orderNumber = orderNumber;
    }

    public UUID getCustomerId() {
        return customerId;
    }

    public void setCustomerId(UUID customerId) {
        this.customerId = customerId;
    }

    public UUID getPartId() {
        return partId;
    }

    public void setPartId(UUID partId) {
        this.partId = partId;
    }

    public String getPartNumber() {
        return partNumber;
    }

    public void setPartNumber(String partNumber) {
        this.partNumber = partNumber;
    }

    public String getPartName() {
        return partName;
    }

    public void setPartName(String partName) {
        this.partName = partName;
    }

    public BigDecimal getUnitPrice() {
        return unitPrice;
    }

    public void setUnitPrice(BigDecimal unitPrice) {
        this.unitPrice = unitPrice;
    }

    public Integer getQuantity() {
        return quantity;
    }

    public void setQuantity(Integer quantity) {
        this.quantity = quantity;
    }

    public BigDecimal getTotalAmount() {
        return totalAmount;
    }

    public void setTotalAmount(BigDecimal totalAmount) {
        this.totalAmount = totalAmount;
    }

    public CustomerPartOrderType getOrderType() {
        return orderType;
    }

    public void setOrderType(CustomerPartOrderType orderType) {
        this.orderType = orderType;
    }

    public String getContactName() {
        return contactName;
    }

    public void setContactName(String contactName) {
        this.contactName = contactName;
    }

    public String getContactPhone() {
        return contactPhone;
    }

    public void setContactPhone(String contactPhone) {
        this.contactPhone = contactPhone;
    }

    public String getVehicleInfo() {
        return vehicleInfo;
    }

    public void setVehicleInfo(String vehicleInfo) {
        this.vehicleInfo = vehicleInfo;
    }

    public LocalDate getAppointmentDate() {
        return appointmentDate;
    }

    public void setAppointmentDate(LocalDate appointmentDate) {
        this.appointmentDate = appointmentDate;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }

    public CustomerPartOrderStatus getStatus() {
        return status;
    }

    public void setStatus(CustomerPartOrderStatus status) {
        this.status = status;
    }

    public String getCancelReason() {
        return cancelReason;
    }

    public void setCancelReason(String cancelReason) {
        this.cancelReason = cancelReason;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(LocalDateTime updatedAt) {
        this.updatedAt = updatedAt;
    }
}
