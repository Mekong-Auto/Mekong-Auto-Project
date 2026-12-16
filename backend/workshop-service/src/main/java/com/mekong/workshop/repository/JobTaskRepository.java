package com.mekong.workshop.repository;

import com.mekong.workshop.entity.JobTask;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.time.LocalDateTime;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface JobTaskRepository extends JpaRepository<JobTask, UUID> {

    @Query("""
            select task from JobTask task
            join JobCard card on card.id = task.jobCardId
            where (
                    (:technicianMode = true
                     and card.handedOffAt is not null
                     and (task.technicianId = :authenticatedTechnicianId
                          or card.leadTechnicianId = :authenticatedTechnicianId
                          or card.helperTechnicianId = :authenticatedTechnicianId))
                    or (:technicianMode = false
                        and (:filterByRequestedTechnician = false
                             or task.technicianId = :requestedTechnicianId))
                  )
              and (:filterByStatus = false or task.status = :status)
              and (:filterByFromAt = false or card.createdAt >= :fromAt)
              and (:filterByToExclusive = false or card.createdAt < :toExclusive)
              and (:includeHistorical = true
                   or :filterByStatus = true
                   or :filterByFromAt = true
                   or :filterByToExclusive = true
                   or :filterByRequestedTechnician = true
                   or task.status in :activeStatuses
                   or card.createdAt >= :recentCutoff)
              and (:technicianMode = false or task.status in :technicianVisibleStatuses)
            order by card.createdAt desc, task.id
            """)
    Page<JobTask> findTechnicianTasksForList(
            @Param("requestedTechnicianId") UUID requestedTechnicianId,
            @Param("authenticatedTechnicianId") UUID authenticatedTechnicianId,
            @Param("technicianMode") boolean technicianMode,
            @Param("filterByRequestedTechnician") boolean filterByRequestedTechnician,
            @Param("filterByStatus") boolean filterByStatus,
            @Param("status") String status,
            @Param("filterByFromAt") boolean filterByFromAt,
            @Param("fromAt") LocalDateTime fromAt,
            @Param("filterByToExclusive") boolean filterByToExclusive,
            @Param("toExclusive") LocalDateTime toExclusive,
            @Param("includeHistorical") boolean includeHistorical,
            @Param("recentCutoff") LocalDateTime recentCutoff,
            @Param("activeStatuses") List<String> activeStatuses,
            @Param("technicianVisibleStatuses") List<String> technicianVisibleStatuses,
            Pageable pageable);

    List<JobTask> findByJobCardId(UUID jobCardId);

    List<JobTask> findByJobCardIdIn(List<UUID> jobCardIds);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select task from JobTask task where task.jobCardId = :jobCardId order by task.id")
    List<JobTask> findByJobCardIdForUpdate(@Param("jobCardId") UUID jobCardId);

    List<JobTask> findByTechnicianId(UUID technicianId);

    List<JobTask> findByStatusIn(List<String> statuses);

    boolean existsByBayIdAndStatusIn(Short bayId, List<String> statuses);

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
