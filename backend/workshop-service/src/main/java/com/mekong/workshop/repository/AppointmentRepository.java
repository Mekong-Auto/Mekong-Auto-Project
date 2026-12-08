package com.mekong.workshop.repository;

import com.mekong.workshop.entity.Appointment;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface AppointmentRepository extends JpaRepository<Appointment, UUID> {

    List<Appointment> findByVin(String vin);

    Page<Appointment> findByCustomerId(UUID customerId, Pageable pageable);

    Optional<Appointment> findByAppointmentCode(String appointmentCode);

    Optional<Appointment> findByAppointmentCodeIgnoreCase(String appointmentCode);

    List<Appointment> findByVinInAndStatusIn(List<String> vins, List<String> statuses);

    @Query("select appointment from Appointment appointment where appointment.id = :id")
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<Appointment> findByIdForUpdate(@Param("id") UUID id);

    long countByAppointmentDateGreaterThanEqualAndAppointmentDateLessThanAndStatusIn(
            LocalDateTime start, LocalDateTime end, List<String> statuses);

    long countByAppointmentDateGreaterThanEqualAndAppointmentDateLessThanAndIdNotAndStatusIn(
            LocalDateTime start, LocalDateTime end, UUID excludedId, List<String> statuses);

    @Query(value = """
            SELECT COUNT(*)
            FROM public.service_appointments appointment
            WHERE appointment.status IN (:statuses)
              AND appointment.scheduled_time < :rangeEnd
              AND appointment.scheduled_time
                    + (appointment.estimated_duration_minutes * INTERVAL '1 minute') > :rangeStart
              AND (CAST(:excludedId AS uuid) IS NULL OR appointment.appointment_id <> :excludedId)
            """, nativeQuery = true)
    long countOverlappingAppointments(
            @Param("rangeStart") LocalDateTime rangeStart,
            @Param("rangeEnd") LocalDateTime rangeEnd,
            @Param("statuses") List<String> statuses,
            @Param("excludedId") UUID excludedId);

    @Query(value = """
            SELECT EXISTS (
                SELECT 1
                FROM public.service_appointments appointment
                WHERE appointment.vin = :vin
                  AND appointment.status IN (:statuses)
                  AND appointment.scheduled_time < :rangeEnd
                  AND appointment.scheduled_time
                        + (appointment.estimated_duration_minutes * INTERVAL '1 minute') > :rangeStart
                  AND (CAST(:excludedId AS uuid) IS NULL OR appointment.appointment_id <> :excludedId)
            )
            """, nativeQuery = true)
    boolean existsOverlappingAppointmentForVin(
            @Param("vin") String vin,
            @Param("rangeStart") LocalDateTime rangeStart,
            @Param("rangeEnd") LocalDateTime rangeEnd,
            @Param("statuses") List<String> statuses,
            @Param("excludedId") UUID excludedId);
}
