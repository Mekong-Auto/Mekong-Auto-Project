package com.mekong.workshop.repository;

import com.mekong.workshop.entity.JobCard;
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
import java.util.UUID;

@Repository
public interface JobCardRepository extends JpaRepository<JobCard, UUID> {

    @Query("""
            select card from JobCard card
            where (:filterByVin = false or card.vin = :vin)
              and (:filterByStatus = false or card.status = :status)
              and (:filterByFromAt = false or card.createdAt >= :fromAt)
              and (:filterByToExclusive = false or card.createdAt < :toExclusive)
              and (:includeHistorical = true
                   or :filterByStatus = true
                   or :filterByFromAt = true
                   or :filterByToExclusive = true
                   or :filterByVin = true
                   or card.status in :activeStatuses
                   or card.createdAt >= :recentCutoff)
              and (
                   :roleScope = 'ALL'
                   or (:roleScope = 'HANDED_OFF'
                       and (card.handedOffAt is not null or card.status in ('COMPLETED', 'CLOSED')))
                   or (:roleScope = 'ADVISOR'
                       and (card.serviceAdvisorId = :personnelId or card.handedOffBy = :personnelId))
                   or (:roleScope = 'TECHNICIAN'
                       and (card.handedOffAt is not null or card.status in ('COMPLETED', 'CLOSED'))
                       and (card.leadTechnicianId = :personnelId
                            or card.helperTechnicianId = :personnelId
                            or exists (
                                select task.id from JobTask task
                                where task.jobCardId = card.id and task.technicianId = :personnelId
                            )))
                   or (:roleScope = 'CUSTOMER' and card.customerId = :customerId)
              )
            order by card.createdAt desc, card.id
            """)
    Page<JobCard> findVisibleForList(
            @Param("roleScope") String roleScope,
            @Param("personnelId") UUID personnelId,
            @Param("customerId") UUID customerId,
            @Param("filterByVin") boolean filterByVin,
            @Param("vin") String vin,
            @Param("filterByStatus") boolean filterByStatus,
            @Param("status") String status,
            @Param("filterByFromAt") boolean filterByFromAt,
            @Param("fromAt") LocalDateTime fromAt,
            @Param("filterByToExclusive") boolean filterByToExclusive,
            @Param("toExclusive") LocalDateTime toExclusive,
            @Param("includeHistorical") boolean includeHistorical,
            @Param("recentCutoff") LocalDateTime recentCutoff,
            @Param("activeStatuses") List<String> activeStatuses,
            Pageable pageable);

    List<JobCard> findByVin(String vin);

    List<JobCard> findByCustomerId(UUID customerId);

    List<JobCard> findByCustomerIdAndVin(UUID customerId, String vin);

    List<JobCard> findByStatus(String status);

    Page<JobCard> findByStatus(String status, Pageable pageable);

    List<JobCard> findByStatusIn(List<String> statuses);

    List<JobCard> findByServiceAdvisorIdOrHandedOffBy(UUID serviceAdvisorId, UUID handedOffBy);

    List<JobCard> findByHandedOffAtIsNotNull();

    List<JobCard> findByLeadTechnicianIdOrHelperTechnicianId(UUID leadTechnicianId, UUID helperTechnicianId);

    List<JobCard> findByVinAndStatusIn(String vin, List<String> statuses);

    @Query("""
            select count(card)
            from JobCard card
            where card.id <> :excludedJobCardId
              and card.status in :activeStatuses
              and (
                card.leadTechnicianId = :technicianId
                or card.helperTechnicianId = :technicianId
                or exists (
                  select task.id from JobTask task
                  where task.jobCardId = card.id
                    and task.technicianId = :technicianId
                    and task.status in ('DISPATCHED', 'IN_PROGRESS', 'PAUSED')
                )
              )
            """)
    long countActiveJobCardsUsingTechnician(
            @Param("technicianId") UUID technicianId,
            @Param("excludedJobCardId") UUID excludedJobCardId,
            @Param("activeStatuses") List<String> activeStatuses);

    @Query("""
            select count(card)
            from JobCard card
            where card.id <> :excludedJobCardId
              and card.status in :activeStatuses
              and (
                card.primaryBayId = :bayId
                or exists (
                  select task.id from JobTask task
                  where task.jobCardId = card.id and task.bayId = :bayId
                )
              )
            """)
    long countActiveJobCardsUsingBay(
            @Param("bayId") Short bayId,
            @Param("excludedJobCardId") UUID excludedJobCardId,
            @Param("activeStatuses") List<String> activeStatuses);

    java.util.Optional<JobCard> findByAppointmentId(UUID appointmentId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select card from JobCard card where card.id = :jobCardId")
    java.util.Optional<JobCard> findByIdForUpdate(@Param("jobCardId") UUID jobCardId);

    java.util.Optional<JobCard> findFirstByReceptionIdAndStatusNotInOrderByCreatedAtDesc(
            UUID receptionId, List<String> terminalStatuses);

    boolean existsByReceptionId(UUID receptionId);

    boolean existsByRecallCampaignVinId(UUID recallCampaignVinId);

    java.util.Optional<JobCard> findFirstByVinAndStatusNotInOrderByCreatedAtDesc(
            String vin, List<String> terminalStatuses);

    @Query("select card.status, count(card) from JobCard card group by card.status")
    List<Object[]> countGroupedByStatus();

    List<JobCard> findByStatusInAndEndTimeGreaterThanEqualAndEndTimeLessThan(
            java.util.Collection<String> statuses, LocalDateTime fromInclusive, LocalDateTime toExclusive);

    List<JobCard> findByCreatedAtGreaterThanEqualAndCreatedAtLessThan(
            LocalDateTime fromInclusive, LocalDateTime toExclusive);

    List<JobCard> findByStatusNotIn(java.util.Collection<String> statuses);

    @Query("""
            select card from JobCard card
            where card.createdAt >= :fromAt
              and card.createdAt < :toExclusive
              and (:filterByVin = false or upper(card.vin) like :vinPattern)
              and (:filterByStatus = false or upper(card.status) = :status)
              and (:filterByServiceType = false or upper(card.serviceType) = :serviceType)
            order by card.createdAt desc, card.id desc
            """)
    Page<JobCard> findForVehicleHistoryReport(
            @Param("fromAt") LocalDateTime fromAt,
            @Param("toExclusive") LocalDateTime toExclusive,
            @Param("filterByVin") boolean filterByVin,
            @Param("vinPattern") String vinPattern,
            @Param("filterByStatus") boolean filterByStatus,
            @Param("status") String status,
            @Param("filterByServiceType") boolean filterByServiceType,
            @Param("serviceType") String serviceType,
            Pageable pageable);
}
