package com.mekong.workshop.repository;

import com.mekong.workshop.entity.AppointmentHistory;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface AppointmentHistoryRepository extends JpaRepository<AppointmentHistory, UUID> {
    List<AppointmentHistory> findByAppointmentIdOrderByChangedAtAscIdAsc(UUID appointmentId);

    java.util.Optional<AppointmentHistory> findFirstByAppointmentIdAndEventTypeOrderByChangedAtDescIdDesc(
            UUID appointmentId, String eventType);
}
