package com.mekong.parts.dto.oem;

public class OemPartsOrderResponseDTO {

    private String orderId;
    private String status;
    private String expectedDelivery;
    private String message;

    public OemPartsOrderResponseDTO() {
    }

    public OemPartsOrderResponseDTO(String orderId, String status, String expectedDelivery, String message) {
        this.orderId = orderId;
        this.status = status;
        this.expectedDelivery = expectedDelivery;
        this.message = message;
    }

    public String getOrderId() {
        return orderId;
    }

    public void setOrderId(String orderId) {
        this.orderId = orderId;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public String getExpectedDelivery() {
        return expectedDelivery;
    }

    public void setExpectedDelivery(String expectedDelivery) {
        this.expectedDelivery = expectedDelivery;
    }

    public String getMessage() {
        return message;
    }

    public void setMessage(String message) {
        this.message = message;
    }
}
