package com.mekong.workshop.repository;

import com.mekong.workshop.entity.QcInspection;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface QcInspectionRepository extends JpaRepository<QcInspection, UUID> {
    List<QcInspection> findByJobCardId(UUID jobCardId);

    List<QcInspection> findByJobCardIdOrderByInspectedAtDescIdDesc(UUID jobCardId);

    List<QcInspection> findByInspectedAtGreaterThanEqualAndInspectedAtLessThan(
            LocalDateTime fromInclusive, LocalDateTime toExclusive);

    List<QcInspection> findByJobCardIdInOrderByInspectedAtAscIdAsc(Collection<UUID> jobCardIds);
}
