package com.mekong.parts.dto.customerorder;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.util.UUID;

public class CreateCustomerPartOrderRequestDTO {

    private UUID customerId;

    @NotNull(message = "Mã phụ tùng không được để trống")
    private UUID partId;

    @Min(value = 1, message = "Số lượng đặt tối thiểu là 1")
    @Max(value = 99, message = "Số lượng đặt tối đa mỗi lần là 99")
    private Integer quantity = 1;

    @NotNull(message = "Hình thức đặt phụ tùng không được để trống")
    private CustomerPartOrderType orderType;

    @NotBlank(message = "Họ và tên người liên hệ không được để trống")
    @Size(min = 2, max = 128, message = "Họ và tên phải từ 2 đến 128 ký tự")
    private String contactName;

    @NotBlank(message = "Số điện thoại liên hệ không được để trống")
    @Size(max = 20, message = "Số điện thoại không được vượt quá 20 ký tự")
    private String contactPhone;

    @NotBlank(message = "Biển số / dòng xe không được để trống")
    @Size(min = 3, max = 128, message = "Biển số / dòng xe phải từ 3 đến 128 ký tự")
    private String vehicleInfo;

    private LocalDate appointmentDate;

    @Size(max = 500, message = "Ghi chú không được vượt quá 500 ký tự")
    private String notes;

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

    public Integer getQuantity() {
        return quantity;
    }

    public void setQuantity(Integer quantity) {
        this.quantity = quantity;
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
}
