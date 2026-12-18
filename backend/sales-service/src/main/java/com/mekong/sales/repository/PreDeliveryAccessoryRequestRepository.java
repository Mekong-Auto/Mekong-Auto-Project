package com.mekong.sales.repository;

import com.mekong.sales.entity.PreDeliveryAccessoryRequest;
import com.mekong.sales.entity.PreDeliveryControlState;
import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PreDeliveryAccessoryRequestRepository extends JpaRepository<PreDeliveryAccessoryRequest, UUID> {
    List<PreDeliveryAccessoryRequest> findByContractIdOrderByCreatedAtDesc(UUID contractId);

    Optional<PreDeliveryAccessoryRequest> findByIdAndOwnerSalesStaffId(UUID id, UUID ownerSalesStaffId);

    @Query("select r from PreDeliveryAccessoryRequest r where r.contractId = :contractId and r.controlState <> com.mekong.sales.entity.PreDeliveryControlState.CANCELLED")
    Optional<PreDeliveryAccessoryRequest> findActiveByContractId(@Param("contractId") UUID contractId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from PreDeliveryAccessoryRequest r where r.id = :id")
    Optional<PreDeliveryAccessoryRequest> lockById(@Param("id") UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from PreDeliveryAccessoryRequest r where r.id = :id and r.ownerSalesStaffId = :owner")
    Optional<PreDeliveryAccessoryRequest> lockByIdAndOwner(@Param("id") UUID id, @Param("owner") UUID owner);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from PreDeliveryAccessoryRequest r where r.contractId = :contractId and r.controlState <> com.mekong.sales.entity.PreDeliveryControlState.CANCELLED")
    Optional<PreDeliveryAccessoryRequest> lockActiveByContractId(@Param("contractId") UUID contractId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from PreDeliveryAccessoryRequest r where r.contractId = :contractId order by r.createdAt desc, r.id desc")
    List<PreDeliveryAccessoryRequest> lockAllByContractId(@Param("contractId") UUID contractId);

    boolean existsByContractIdAndControlStateNot(UUID contractId, PreDeliveryControlState controlState);
}
