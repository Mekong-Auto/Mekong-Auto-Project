package com.mekong.workshop.entity;

import jakarta.persistence.*;
import lombok.Data;
import lombok.NoArgsConstructor;
import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "csat_surveys")
@Data
@NoArgsConstructor
public class CsatSurvey {
    @Id @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @Column(name = "job_card_id", nullable = false, unique = true)
    private UUID jobCardId;
    @Column(nullable = false)
    private Integer rating;
    private String comment;
    @Column(name = "submitted_by", nullable = false)
    private String submittedBy;
    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;
}
