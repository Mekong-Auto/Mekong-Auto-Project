package com.mekong.workshop.repository;

import com.mekong.workshop.entity.JobCardChangeLog;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface JobCardChangeLogRepository extends JpaRepository<JobCardChangeLog, UUID> {
    List<JobCardChangeLog> findByJobCardIdOrderByChangedAtAscIdAsc(UUID jobCardId);

    boolean existsByJobCardIdAndActionType(UUID jobCardId, String actionType);
}
