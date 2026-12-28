package com.mekong.workshop.repository;

import com.mekong.workshop.entity.WarrantyReturnedPart;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface WarrantyReturnedPartRepository extends JpaRepository<WarrantyReturnedPart, UUID> {

    List<WarrantyReturnedPart> findByWarrantyClaimIdOrderByCreatedAtDesc(Long warrantyClaimId);

    List<WarrantyReturnedPart> findByWarrantyClaimIdInOrderByCreatedAtDesc(Collection<Long> warrantyClaimIds);

    List<WarrantyReturnedPart> findByJobCardIdOrderByCreatedAtDesc(UUID jobCardId);

    List<WarrantyReturnedPart> findByJobCardIdInOrderByCreatedAtDesc(Collection<UUID> jobCardIds);

    List<WarrantyReturnedPart> findAllByOrderByCreatedAtDesc();

    List<WarrantyReturnedPart> findByReturnStatusAndCreatedAtBeforeOrderByCreatedAtAsc(
            String returnStatus, OffsetDateTime cutoff);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select part from WarrantyReturnedPart part where part.id = :id")
    Optional<WarrantyReturnedPart> findByIdForUpdate(@Param("id") UUID id);
}
