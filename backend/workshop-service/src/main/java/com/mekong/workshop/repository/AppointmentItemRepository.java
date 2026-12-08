package com.mekong.workshop.repository;

import com.mekong.workshop.entity.AppointmentItem;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface AppointmentItemRepository extends JpaRepository<AppointmentItem, UUID> {
    List<AppointmentItem> findByAppointmentIdOrderById(UUID appointmentId);

    List<AppointmentItem> findByAppointmentIdInOrderByAppointmentIdAscIdAsc(List<UUID> appointmentIds);
}
