package com.mekong.workshop.repository;

import com.mekong.workshop.entity.InspectionReport;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;
import java.util.UUID;

public interface InspectionReportRepository extends JpaRepository<InspectionReport, UUID> {
    Optional<InspectionReport> findFirstByJobCardIdOrderByCreatedAtDesc(UUID jobCardId);
    boolean existsByJobCardIdAndStatus(UUID jobCardId, String status);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select report from InspectionReport report where report.id = :id")
    Optional<InspectionReport> findByIdForUpdate(@Param("id") UUID id);
}
