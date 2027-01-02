package com.mekong.workshop.repository;

import com.mekong.workshop.entity.PreDeliveryPartsLink;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface PreDeliveryPartsLinkRepository extends JpaRepository<PreDeliveryPartsLink, UUID> {
    List<PreDeliveryPartsLink> findBySalesRequestIdAndJobCardIdAndResourceStatus(
            UUID salesRequestId, UUID jobCardId, String resourceStatus);

    List<PreDeliveryPartsLink> findByJobCardIdAndResourceStatus(
            UUID jobCardId, String resourceStatus);

    List<PreDeliveryPartsLink> findByJobCardIdAndResourceTypeAndResourceStatus(
            UUID jobCardId, String resourceType, String resourceStatus);

    boolean existsBySalesRequestIdAndJobCardIdAndRequestVersionAndResourceTypeAndResourceStatus(
            UUID salesRequestId, UUID jobCardId, Integer requestVersion, String resourceType, String resourceStatus);
}
