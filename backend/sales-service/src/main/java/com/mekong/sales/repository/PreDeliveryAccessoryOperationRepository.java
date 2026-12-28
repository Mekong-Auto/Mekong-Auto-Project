package com.mekong.sales.repository;

import com.mekong.sales.entity.PreDeliveryAccessoryOperation;
import com.mekong.sales.entity.PreDeliveryOperationType;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PreDeliveryAccessoryOperationRepository extends JpaRepository<PreDeliveryAccessoryOperation, UUID> {
    Optional<PreDeliveryAccessoryOperation> findBySalesRequestIdAndOperationTypeAndIdempotencyKey(
            UUID salesRequestId,
            PreDeliveryOperationType operationType,
            String idempotencyKey);

    Optional<PreDeliveryAccessoryOperation> findFirstBySalesRequestIdAndRequestVersionAndOperationTypeOrderByCreatedAtDesc(
            UUID salesRequestId,
            int requestVersion,
            PreDeliveryOperationType operationType);

    Optional<PreDeliveryAccessoryOperation> findFirstBySalesRequestIdAndOperationTypeOrderByRequestVersionDescCreatedAtDesc(
            UUID salesRequestId,
            PreDeliveryOperationType operationType);

    boolean existsBySalesRequestIdAndOperationType(UUID salesRequestId, PreDeliveryOperationType operationType);

    java.util.List<PreDeliveryAccessoryOperation> findBySalesRequestIdAndOperationTypeOrderByCreatedAtDesc(
            UUID salesRequestId,
            PreDeliveryOperationType operationType);
}
