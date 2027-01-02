package com.mekong.workshop.repository;

import com.mekong.workshop.entity.PreDeliveryAccessoryRequest;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PreDeliveryAccessoryRequestRepository
        extends JpaRepository<PreDeliveryAccessoryRequest, UUID> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select request from PreDeliveryAccessoryRequest request where request.salesRequestId = :id")
    Optional<PreDeliveryAccessoryRequest> findByIdForUpdate(@Param("id") UUID id);

    List<PreDeliveryAccessoryRequest> findByVinOrderByCreatedAtDesc(String vin);

    List<PreDeliveryAccessoryRequest> findByJobCardIdAndSalesRequestIdNot(UUID jobCardId, UUID salesRequestId);

    long countByExecutionStatus(String executionStatus);

    List<PreDeliveryAccessoryRequest> findByExecutionStatusNotIn(Collection<String> excludedStatuses);
}
