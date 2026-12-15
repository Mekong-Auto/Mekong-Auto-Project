package com.mekong.workshop.repository;

import com.mekong.workshop.entity.JobCardStatusHistory;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface JobCardStatusHistoryRepository extends JpaRepository<JobCardStatusHistory, Long> {

    List<JobCardStatusHistory> findByJobCardIdOrderByChangedAtAscIdAsc(UUID jobCardId);

    List<JobCardStatusHistory> findByJobCardIdInOrderByChangedAtAscIdAsc(List<UUID> jobCardIds);
}
