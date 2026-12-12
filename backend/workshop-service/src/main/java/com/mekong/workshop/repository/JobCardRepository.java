package com.mekong.workshop.repository;

import com.mekong.workshop.entity.JobCard;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface JobCardRepository extends JpaRepository<JobCard, UUID> {

    List<JobCard> findByVin(String vin);

    List<JobCard> findByCustomerId(UUID customerId);

    List<JobCard> findByCustomerIdAndVin(UUID customerId, String vin);

    List<JobCard> findByStatus(String status);

    List<JobCard> findByServiceAdvisorIdOrHandedOffBy(UUID serviceAdvisorId, UUID handedOffBy);

    List<JobCard> findByHandedOffAtIsNotNull();

    List<JobCard> findByLeadTechnicianIdOrHelperTechnicianId(UUID leadTechnicianId, UUID helperTechnicianId);

    List<JobCard> findByVinAndStatusIn(String vin, List<String> statuses);

    java.util.Optional<JobCard> findByAppointmentId(UUID appointmentId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select card from JobCard card where card.id = :jobCardId")
    java.util.Optional<JobCard> findByIdForUpdate(@Param("jobCardId") UUID jobCardId);

    java.util.Optional<JobCard> findFirstByReceptionIdAndStatusNotInOrderByCreatedAtDesc(
            UUID receptionId, List<String> terminalStatuses);

    boolean existsByReceptionId(UUID receptionId);

    java.util.Optional<JobCard> findFirstByVinAndStatusNotInOrderByCreatedAtDesc(
            String vin, List<String> terminalStatuses);

    @Query("select card.status, count(card) from JobCard card group by card.status")
    List<Object[]> countGroupedByStatus();
}
