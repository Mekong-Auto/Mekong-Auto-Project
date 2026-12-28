package com.mekong.workshop.repository;

import com.mekong.workshop.entity.PreDeliveryAccessoryItem;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface PreDeliveryAccessoryItemRepository extends JpaRepository<PreDeliveryAccessoryItem, UUID> {
    List<PreDeliveryAccessoryItem> findBySalesRequestIdAndRequestVersionOrderBySalesItemId(
            UUID salesRequestId, Integer requestVersion);

    List<PreDeliveryAccessoryItem> findBySalesItemId(UUID salesItemId);

    boolean existsBySalesItemId(UUID salesItemId);

    void deleteBySalesRequestIdAndRequestVersion(UUID salesRequestId, Integer requestVersion);
}
