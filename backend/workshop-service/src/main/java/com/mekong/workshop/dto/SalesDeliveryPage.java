package com.mekong.workshop.dto;

import java.util.List;

public record SalesDeliveryPage(
        List<WorkshopDeliveryResponse> data,
        Meta meta) {
    public record Meta(int page, int pageSize, long total, int totalPages) {
    }
}
