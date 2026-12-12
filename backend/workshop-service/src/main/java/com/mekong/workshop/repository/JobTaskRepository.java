package com.mekong.workshop.repository;

import com.mekong.workshop.entity.JobTask;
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
public interface JobTaskRepository extends JpaRepository<JobTask, UUID> {

    List<JobTask> findByJobCardId(UUID jobCardId);

    List<JobTask> findByJobCardIdIn(List<UUID> jobCardIds);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select task from JobTask task where task.jobCardId = :jobCardId order by task.id")
    List<JobTask> findByJobCardIdForUpdate(@Param("jobCardId") UUID jobCardId);

    List<JobTask> findByTechnicianId(UUID technicianId);

    List<JobTask> findByStatusIn(List<String> statuses);

    boolean existsByJobCardIdAndTaskName(UUID jobCardId, String taskName);

    Optional<JobTask> findBySourceReportItemId(UUID sourceReportItemId);

    boolean existsByTechnicianIdAndStatusInAndIdNot(UUID technicianId, List<String> statuses, UUID taskId);

    boolean existsByBayIdAndStatusInAndIdNot(Short bayId, List<String> statuses, UUID taskId);

    boolean existsByTechnicianIdAndStatusInAndJobCardIdNot(
            UUID technicianId, List<String> statuses, UUID jobCardId);

    boolean existsByBayIdAndStatusInAndJobCardIdNot(Short bayId, List<String> statuses, UUID jobCardId);

    boolean existsByJobCardIdAndTechnicianId(UUID jobCardId, UUID technicianId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select task from JobTask task where task.id = :taskId")
    Optional<JobTask> findByIdForUpdate(@Param("taskId") UUID taskId);

    @Query("select distinct task.bayId from JobTask task where task.bayId is not null and task.status in :statuses")
    List<Short> findDistinctBayIdsByStatusIn(@Param("statuses") List<String> statuses);
}
