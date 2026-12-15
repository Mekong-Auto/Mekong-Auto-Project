package com.mekong.workshop.entity;

import jakarta.persistence.*;
import lombok.Data;
import lombok.NoArgsConstructor;
import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "recall_campaign_vins",
       uniqueConstraints = @UniqueConstraint(columnNames = {"campaign_id", "vin"}))
@Data
@NoArgsConstructor
public class RecallCampaignVin {
    @Id @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @Column(name = "campaign_id", nullable = false)
    private UUID campaignId;
    @Column(nullable = false, length = 17)
    private String vin;
    @Column(nullable = false)
    private boolean invited;
    @Column(name = "invited_at")
    private OffsetDateTime invitedAt;
    @Column(nullable = false)
    private boolean resolved;
    @Column(name = "completion_status", length = 32)
    private String completionStatus;
    @Column(name = "completed_at")
    private OffsetDateTime completedAt;
    @Column(name = "job_card_number", length = 32)
    private String jobCardNumber;
}
