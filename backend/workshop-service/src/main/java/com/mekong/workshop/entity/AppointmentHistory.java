package com.mekong.workshop.entity;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.mekong.workshop.util.VietnamLocalDateTimeSerializer;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "appointment_history")
@Data
@NoArgsConstructor
public class AppointmentHistory {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "appointment_id", nullable = false)
    private UUID appointmentId;

    @Column(name = "event_type", nullable = false, length = 24)
    private String eventType;

    @Column(name = "previous_status", length = 24)
    private String previousStatus;

    @Column(name = "new_status", length = 24)
    private String newStatus;

    @Column(name = "previous_scheduled_time")
    @JsonSerialize(using = VietnamLocalDateTimeSerializer.class)
    private LocalDateTime previousScheduledTime;

    @Column(name = "new_scheduled_time")
    @JsonSerialize(using = VietnamLocalDateTimeSerializer.class)
    private LocalDateTime newScheduledTime;

    @Column(name = "actor_identifier", nullable = false, length = 128)
    private String actorIdentifier;

    @Column(name = "actor_role", nullable = false, length = 32)
    private String actorRole;

    @Column(length = 1000)
    private String reason;

    @Column(name = "early_minutes")
    private Integer earlyMinutes;

    @Column(name = "late_minutes")
    private Integer lateMinutes;

    @Column(name = "punctuality_status", length = 16)
    private String punctualityStatus;

    @Column(name = "changed_at", nullable = false)
    @JsonSerialize(using = VietnamLocalDateTimeSerializer.class)
    private LocalDateTime changedAt;
}
