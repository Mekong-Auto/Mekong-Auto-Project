package com.mekong.workshop.repository;

import com.mekong.workshop.entity.WarrantyClaim;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface WarrantyClaimRepository extends JpaRepository<WarrantyClaim, Long> {
    List<WarrantyClaim> findByVin(String vin);

    List<WarrantyClaim> findByVinIn(List<String> vins);

    List<WarrantyClaim> findByJobCardIdIn(Collection<UUID> jobCardIds);

    Optional<WarrantyClaim> findFirstByVinAndStatusInOrderByClaimDateDescIdDesc(
            String vin, List<String> statuses);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select claim from WarrantyClaim claim where claim.id = :id")
    Optional<WarrantyClaim> findByIdForUpdate(@Param("id") Long id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select claim from WarrantyClaim claim where claim.vin = :vin and claim.status in :statuses "
            + "order by claim.claimDate desc, claim.id desc")
    List<WarrantyClaim> findOpenByVinForUpdate(
            @Param("vin") String vin, @Param("statuses") List<String> statuses);

    Optional<WarrantyClaim> findFirstByJobCardIdAndClaimTypeIgnoreCaseOrderByIdDesc(
            UUID jobCardId, String claimType);

    @Query("""
            select claim from WarrantyClaim claim
            where coalesce(claim.claimDate, claim.statusUpdatedAt) >= :fromTime
              and coalesce(claim.claimDate, claim.statusUpdatedAt) < :toTime
            """)
    List<WarrantyClaim> findInPeriod(
            @Param("fromTime") java.time.LocalDateTime fromTime,
            @Param("toTime") java.time.LocalDateTime toTime);
}
