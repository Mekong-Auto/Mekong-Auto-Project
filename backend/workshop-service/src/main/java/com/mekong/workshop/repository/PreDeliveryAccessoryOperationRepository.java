package com.mekong.workshop.repository;

import com.mekong.workshop.entity.PreDeliveryAccessoryOperation;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface PreDeliveryAccessoryOperationRepository extends JpaRepository<PreDeliveryAccessoryOperation, UUID> {
    Optional<PreDeliveryAccessoryOperation> findBySalesRequestIdAndOperationTypeAndIdempotencyKey(
            UUID salesRequestId, String operationType, String idempotencyKey);
}
