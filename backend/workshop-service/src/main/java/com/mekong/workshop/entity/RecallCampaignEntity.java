package com.mekong.workshop.entity;

import jakarta.persistence.*;
import lombok.Data;
import lombok.NoArgsConstructor;
import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "recall_campaigns")
@Data
@NoArgsConstructor
public class RecallCampaignEntity {
    @Id @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @Column(name = "campaign_code", nullable = false, unique = true)
    private String campaignCode;
    @Column(nullable = false)
    private String title;
    private String description;
    @Column(name = "default_task_name", nullable = false)
    private String defaultTaskName;
    @Column(nullable = false)
    private String status;
    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;
    @Column(name = "required_part_code")
    private String requiredPartCode;
    @Column(name = "labor_hours")
    private java.math.BigDecimal laborHours;
    @Column(name = "issued_at")
    private OffsetDateTime issuedAt;
    @Column(name = "remedy_type", length = 32)
    private String remedyType;
}
