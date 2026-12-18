package com.mekong.workshop.repository;

import com.mekong.workshop.entity.AppointmentReminder;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AppointmentReminderRepository extends JpaRepository<AppointmentReminder, UUID> {
    Optional<AppointmentReminder> findFirstByAppointmentIdOrderByRemindedAtDescIdDesc(UUID appointmentId);

    @Query(value = """
            WITH ranked_reminders AS (
                SELECT reminder.appointment_id,
                       reminder.reminded_at,
                       reminder.reminded_by,
                       reminder.result,
                       COUNT(*) OVER (PARTITION BY reminder.appointment_id) AS reminder_count,
                       ROW_NUMBER() OVER (
                           PARTITION BY reminder.appointment_id
                           ORDER BY reminder.reminded_at DESC, reminder.id DESC
                       ) AS row_number
                FROM public.appointment_reminders reminder
                WHERE reminder.appointment_id IN (:appointmentIds)
            )
            SELECT latest.appointment_id AS "appointmentId",
                   latest.reminded_at AS "lastRemindedAt",
                   latest.reminded_by AS "lastRemindedBy",
                   latest.result AS "lastReminderResult",
                   latest.reminder_count AS "reminderCount",
                   (SELECT history.changed_at
                    FROM public.appointment_history history
                    WHERE history.appointment_id = latest.appointment_id
                      AND history.event_type = 'RESCHEDULED'
                    ORDER BY history.changed_at DESC, history.id DESC
                    LIMIT 1) AS "lastRescheduledAt"
            FROM ranked_reminders latest
            WHERE latest.row_number = 1
            """, nativeQuery = true)
    List<AppointmentReminderSummary> findSummariesByAppointmentIds(
            @Param("appointmentIds") List<UUID> appointmentIds);
}
