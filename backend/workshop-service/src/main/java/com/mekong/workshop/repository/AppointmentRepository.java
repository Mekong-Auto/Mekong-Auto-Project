package com.mekong.workshop.repository;

import com.mekong.workshop.entity.Appointment;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@Repository
public interface AppointmentRepository extends JpaRepository<Appointment, UUID> {

    List<Appointment> findByVin(String vin);

    Page<Appointment> findByCustomerId(UUID customerId, Pageable pageable);

    long countByAppointmentDateGreaterThanEqualAndAppointmentDateLessThanAndStatusNot(
            LocalDateTime start, LocalDateTime end, String status);
}
