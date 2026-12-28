package com.mekong.workshop.repository;

import com.mekong.workshop.entity.WorkshopDeliverySyncRecord;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.UUID;

public interface WorkshopDeliverySyncRecordRepository
        extends JpaRepository<WorkshopDeliverySyncRecord, UUID> {
    @Query("select deliveryRecord.syncStatus, count(deliveryRecord) "
            + "from WorkshopDeliverySyncRecord deliveryRecord group by deliveryRecord.syncStatus")
    List<Object[]> countBySyncStatus();

    List<WorkshopDeliverySyncRecord> findByVinOrderByHandoverDateDesc(String vin);
}
