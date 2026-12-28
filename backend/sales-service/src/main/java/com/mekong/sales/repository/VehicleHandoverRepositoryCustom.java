package com.mekong.sales.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.time.OffsetDateTime;

public interface VehicleHandoverRepositoryCustom {

    Page<WorkshopDeliveryProjection> findCompletedWorkshopDeliveries(
            String vin,
            OffsetDateTime updatedFrom,
            OffsetDateTime updatedTo,
            Pageable pageable);
}
