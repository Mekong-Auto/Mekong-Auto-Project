package com.mekong.workshop.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "reception_status_history")
@Getter
@Setter
@NoArgsConstructor
public class ReceptionStatusHistory {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "reception_id", nullable = false)
    private UUID receptionId;

    @Column(name = "event_type", nullable = false, length = 24)
    private String eventType;

    @Column(name = "previous_status", length = 16)
    private String previousStatus;

    @Column(name = "new_status", nullable = false, length = 16)
    private String newStatus;

    @Column(name = "actor_identifier", nullable = false, length = 128)
    private String actorIdentifier;

    @Column(name = "actor_role", nullable = false, length = 32)
    private String actorRole;

    @Column(length = 1000)
    private String reason;

    @Column(name = "changed_at", nullable = false)
    private LocalDateTime changedAt;
}
