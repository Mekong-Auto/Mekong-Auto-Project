package com.mekong.parts.repository;

import com.mekong.parts.dto.PartBackorderHoldStatus;
import com.mekong.parts.entity.PartBackorderHold;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface PartBackorderHoldRepository extends JpaRepository<PartBackorderHold, UUID> {

    List<PartBackorderHold> findByJobCardIdAndStatus(UUID jobCardId, PartBackorderHoldStatus status);

    List<PartBackorderHold> findByPartIdAndStatus(UUID partId, PartBackorderHoldStatus status);

    List<PartBackorderHold> findByJobCardIdOrderByCreatedAtDesc(UUID jobCardId);

    List<PartBackorderHold> findByPoId(UUID poId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT h FROM PartBackorderHold h WHERE h.holdId = :holdId")
    Optional<PartBackorderHold> findByIdForUpdate(@Param("holdId") UUID holdId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT h FROM PartBackorderHold h WHERE h.jobCardId = :jobCardId AND h.status = :status")
    List<PartBackorderHold> findByJobCardIdAndStatusForUpdate(@Param("jobCardId") UUID jobCardId,
                                                             @Param("status") PartBackorderHoldStatus status);
}
