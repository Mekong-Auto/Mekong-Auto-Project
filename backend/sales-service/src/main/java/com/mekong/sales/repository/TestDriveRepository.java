package com.mekong.sales.repository;

import com.mekong.sales.entity.*;
import jakarta.persistence.LockModeType;
import java.time.OffsetDateTime;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;

public interface TestDriveRepository extends JpaRepository<TestDriveAppointment, UUID>, JpaSpecificationExecutor<TestDriveAppointment> {
    boolean existsByLeadIdAndStatus(UUID leadId, TestDriveStatus status);
    Optional<TestDriveAppointment> findByIdAndSalesStaffId(UUID id, UUID salesStaffId);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select a from TestDriveAppointment a where a.id = :id")
    Optional<TestDriveAppointment> lockById(@Param("id") UUID id);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select a from TestDriveAppointment a where a.id = :id and a.salesStaffId = :owner")
    Optional<TestDriveAppointment> lockByIdAndOwner(@Param("id") UUID id, @Param("owner") UUID owner);
    String OVERLAP = """
            AND a.status = 'SCHEDULED'
            AND a.appointment_date < :newEnd
            AND COALESCE(a.end_at, a.appointment_date + make_interval(mins => :slotMinutes)) > :newStart
            AND (CAST(:excluded AS uuid) IS NULL OR a.appointment_id <> CAST(:excluded AS uuid))
            )
            """;

    @Query(value = """
            SELECT EXISTS (SELECT 1 FROM public.test_drive_appointments a
            WHERE a.vehicle_inventory_id = :vin
            """ + OVERLAP, nativeQuery = true)
    boolean conflictsVin(@Param("vin") String vin, @Param("newStart") OffsetDateTime newStart,
            @Param("newEnd") OffsetDateTime newEnd, @Param("slotMinutes") int slotMinutes,
            @Param("excluded") UUID excluded);

    @Query(value = """
            SELECT EXISTS (SELECT 1 FROM public.test_drive_appointments a
            WHERE a.sales_staff_id = :staff
            """ + OVERLAP, nativeQuery = true)
    boolean conflictsStaff(@Param("staff") UUID staff, @Param("newStart") OffsetDateTime newStart,
            @Param("newEnd") OffsetDateTime newEnd, @Param("slotMinutes") int slotMinutes,
            @Param("excluded") UUID excluded);
}
