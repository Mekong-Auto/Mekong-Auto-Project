package com.mekong.workshop.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.UUID;
import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.mekong.workshop.util.VietnamLocalDateTimeSerializer;

@Entity
@Table(name = "job_card_status_history")
@Data
@NoArgsConstructor
@AllArgsConstructor
public class JobCardStatusHistory {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "status_history_id")
    private Long id;

    @Column(name = "job_card_id", nullable = false)
    private UUID jobCardId;

    @Column(nullable = false, length = 24)
    private String status;

    @Column(name = "changed_at", nullable = false)
    @JsonSerialize(using = VietnamLocalDateTimeSerializer.class)
    private LocalDateTime changedAt;

    @Column(name = "changed_by", nullable = false, length = 255)
    private String changedBy;
}
