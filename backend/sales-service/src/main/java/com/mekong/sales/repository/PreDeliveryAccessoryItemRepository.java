package com.mekong.sales.repository;

import com.mekong.sales.entity.PreDeliveryAccessoryItem;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PreDeliveryAccessoryItemRepository extends JpaRepository<PreDeliveryAccessoryItem, UUID> {
    List<PreDeliveryAccessoryItem> findBySalesRequestIdAndRequestVersionOrderByIdAsc(UUID salesRequestId, int requestVersion);

    List<PreDeliveryAccessoryItem> findBySalesRequestIdIn(Collection<UUID> salesRequestIds);

    void deleteBySalesRequestIdAndRequestVersion(UUID salesRequestId, int requestVersion);

    boolean existsBySalesRequestIdInAndMandatoryBeforeHandoverTrue(Collection<UUID> salesRequestIds);
}
