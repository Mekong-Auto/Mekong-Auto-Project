package com.mekong.workshop.service;

import com.mekong.workshop.dto.SalesDeliveryPage;
import com.mekong.workshop.dto.WorkshopDeliveryResponse;

import java.time.OffsetDateTime;
import java.util.UUID;

public interface SalesDeliveryClient {
    SalesDeliveryPage getDeliveries(
            int page, int pageSize, OffsetDateTime updatedFrom, OffsetDateTime updatedTo, String vin);

    WorkshopDeliveryResponse getDelivery(UUID handoverId);
}
