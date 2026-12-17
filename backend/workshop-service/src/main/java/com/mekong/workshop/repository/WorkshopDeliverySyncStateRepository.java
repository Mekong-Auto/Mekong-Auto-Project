package com.mekong.workshop.repository;

import com.mekong.workshop.entity.WorkshopDeliverySyncState;
import org.springframework.data.jpa.repository.JpaRepository;

public interface WorkshopDeliverySyncStateRepository
        extends JpaRepository<WorkshopDeliverySyncState, String> {
}
