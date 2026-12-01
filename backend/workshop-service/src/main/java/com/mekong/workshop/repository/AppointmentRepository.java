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

    @Query("select appointment from Appointment appointment where appointment.id = :id")
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<Appointment> findByIdForUpdate(@Param("id") UUID id);

    long countByAppointmentDateGreaterThanEqualAndAppointmentDateLessThanAndStatusIn(
            LocalDateTime start, LocalDateTime end, List<String> statuses);

    long countByAppointmentDateGreaterThanEqualAndAppointmentDateLessThanAndIdNotAndStatusIn(
            LocalDateTime start, LocalDateTime end, UUID excludedId, List<String> statuses);
}
