package com.mekong.sales.entity;

import jakarta.persistence.*;
import java.time.OffsetDateTime;
import java.util.UUID;
import org.hibernate.annotations.DynamicInsert;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@DynamicInsert
@Table(name = "lead_activities", schema = "public")
public class LeadActivity {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "activity_id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "lead_id", nullable = false, updatable = false)
    private UUID leadId;

    @Enumerated(EnumType.STRING)
    @Column(name = "activity_type", nullable = false, length = 24, updatable = false)
    private LeadActivityType activityType;

    // Omit NULL on insert so the database can supply CURRENT_TIMESTAMP.
    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "activity_at", updatable = false)
    private OffsetDateTime occurredAt;

    @Column(nullable = false, length = 300, updatable = false)
    private String summary;

    @Column(columnDefinition = "text", updatable = false)
    private String details;

    @Column(length = 300, updatable = false)
    private String outcome;

    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "next_follow_up_date", updatable = false)
    private OffsetDateTime nextActionAt;

    @Column(name = "created_by", nullable = false, updatable = false)
    private UUID createdBy;

    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "created_at", nullable = false, insertable = false, updatable = false)
    private OffsetDateTime createdAt;

    protected LeadActivity() { }

    public LeadActivity(UUID leadId, LeadActivityType activityType, String summary, String details, String outcome,
            OffsetDateTime occurredAt, OffsetDateTime nextActionAt, UUID createdBy) {
        this.leadId = leadId;
        this.activityType = activityType;
        this.summary = summary;
        this.details = details;
        this.outcome = outcome;
        this.occurredAt = occurredAt;
        this.nextActionAt = nextActionAt;
        this.createdBy = createdBy;
    }

    public UUID getId() { return id; }
    public UUID getLeadId() { return leadId; }
    public LeadActivityType getActivityType() { return activityType; }
    public String getSummary() { return summary; }
    public String getDetails() { return details; }
    public String getOutcome() { return outcome; }
    public OffsetDateTime getOccurredAt() { return occurredAt; }
    public OffsetDateTime getNextActionAt() { return nextActionAt; }
    public UUID getCreatedBy() { return createdBy; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
}
