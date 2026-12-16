package com.mekong.workshop.repository;

import java.time.LocalDateTime;
import java.util.UUID;

public interface AppointmentReminderSummary {
    UUID getAppointmentId();

    LocalDateTime getLastRemindedAt();

    String getLastRemindedBy();

    String getLastReminderResult();

    long getReminderCount();

    LocalDateTime getLastRescheduledAt();
}
