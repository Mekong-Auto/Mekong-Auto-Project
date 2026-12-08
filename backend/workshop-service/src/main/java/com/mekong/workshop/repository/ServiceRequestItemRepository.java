package com.mekong.workshop.repository;

import com.mekong.workshop.entity.ServiceRequestItem;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ServiceRequestItemRepository extends JpaRepository<ServiceRequestItem, UUID> {
    List<ServiceRequestItem> findByReceptionIdOrderByCreatedAtAscIdAsc(UUID receptionId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select item from ServiceRequestItem item where item.id = :id and item.receptionId = :receptionId")
    Optional<ServiceRequestItem> findByIdAndReceptionIdForUpdate(
            @Param("id") UUID id, @Param("receptionId") UUID receptionId);

    @Query("select item.receptionId, count(item.id) from ServiceRequestItem item "
            + "where item.receptionId in :receptionIds group by item.receptionId")
    List<Object[]> countItemsByReceptionIds(@Param("receptionIds") List<UUID> receptionIds);
}
