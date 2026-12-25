package com.mekong.sales.entity;

import jakarta.persistence.*;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;
import org.hibernate.annotations.Generated;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.generator.EventType;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "leads", schema = "public")
public class Lead {
    @Id @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "lead_id", nullable = false, updatable = false)
    private UUID leadId;
    @Column(name = "customer_id")
    private UUID customerId;
    @Column(name = "assigned_sales_staff_id")
    private UUID assignedSalesStaffId;
    @Column(name = "contact_full_name", length = 160)
    private String contactFullName;
    @Column(name = "contact_phone", length = 20)
    private String contactPhone;
    @Column(name = "contact_email", length = 128)
    private String contactEmail;
    @Column(name = "contact_address", length = 500)
    private String contactAddress;
    @Enumerated(EnumType.STRING) @Column(name = "source", nullable = false, length = 32)
    private LeadSource source;
    @Column(name = "interested_model_id", nullable = false)
    private Integer interestedModelId;
    @Enumerated(EnumType.STRING) @Column(name = "lead_status", nullable = false, length = 24)
    private LeadStatus status;
    @DecimalMin("0") @DecimalMax("100") @Digits(integer = 3, fraction = 2)
    @Column(name = "ai_score", nullable = false, precision = 5, scale = 2)
    private BigDecimal aiScore;
    @Enumerated(EnumType.STRING) @Column(name = "ai_classification", nullable = false, length = 8)
    private AiClassification aiClassification;
    @Column(name = "ai_scoring_status", nullable = false, length = 32)
    private String aiScoringStatus = "NOT_SCORED";
    @Column(name = "ai_model_version", length = 120)
    private String aiModelVersion;
    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "ai_scored_at", columnDefinition = "TIMESTAMPTZ")
    private OffsetDateTime aiScoredAt;
    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "last_contact_date", columnDefinition = "TIMESTAMPTZ")
    private OffsetDateTime lastContactDate;
    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "next_follow_up_date", columnDefinition = "TIMESTAMPTZ")
    private OffsetDateTime nextFollowUpDate;
    @Generated(event = EventType.INSERT) @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "created_at", nullable = false, insertable = false, updatable = false, columnDefinition = "TIMESTAMPTZ")
    private OffsetDateTime createdAt;
    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "updated_at", nullable = false, insertable = false, updatable = false, columnDefinition = "TIMESTAMPTZ")
    private OffsetDateTime updatedAt;

    @Column(name = "lead_code", length = 40, updatable = false)
    private String leadCode;
    @Column(name = "budget_min", precision = 15, scale = 2)
    private BigDecimal budgetMin;
    @Column(name = "budget_max", precision = 15, scale = 2)
    private BigDecimal budgetMax;
    @Enumerated(EnumType.STRING)
    @Column(name = "priority", nullable = false, length = 16)
    private LeadPriority priority = LeadPriority.NORMAL;
    @Column(name = "lost_reason", length = 500)
    private String lostReason;
    @Column(name = "created_by", updatable = false)
    private UUID createdBy;
    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "customer_converted_at", columnDefinition = "TIMESTAMPTZ")
    private OffsetDateTime customerConvertedAt;
    @Column(name = "customer_converted_by")
    private UUID customerConvertedBy;

    public String getLeadCode() { return leadCode; }
    public void setLeadCode(String value) { leadCode = value; }
    public BigDecimal getBudgetMin() { return budgetMin; }
    public void setBudgetMin(BigDecimal value) { budgetMin = value; }
    public BigDecimal getBudgetMax() { return budgetMax; }
    public void setBudgetMax(BigDecimal value) { budgetMax = value; }
    public LeadPriority getPriority() { return priority; }
    public void setPriority(LeadPriority value) { priority = value; }
    public String getLostReason() { return lostReason; }
    public void setLostReason(String value) { lostReason = value; }
    public UUID getCreatedBy() { return createdBy; }
    public void setCreatedBy(UUID value) { createdBy = value; }
    public OffsetDateTime getCustomerConvertedAt() { return customerConvertedAt; }
    public void setCustomerConvertedAt(OffsetDateTime value) { customerConvertedAt = value; }
    public UUID getCustomerConvertedBy() { return customerConvertedBy; }
    public void setCustomerConvertedBy(UUID value) { customerConvertedBy = value; }

    public UUID getLeadId() { return leadId; }
    public UUID getCustomerId() { return customerId; }
    public void setCustomerId(UUID value) { customerId = value; }
    public UUID getAssignedSalesStaffId() { return assignedSalesStaffId; }
    public void setAssignedSalesStaffId(UUID value) { assignedSalesStaffId = value; }
    public String getContactFullName() { return contactFullName; }
    public void setContactFullName(String value) { contactFullName = value; }
    public String getContactPhone() { return contactPhone; }
    public void setContactPhone(String value) { contactPhone = value; }
    public String getContactEmail() { return contactEmail; }
    public void setContactEmail(String value) { contactEmail = value; }
    public String getContactAddress() { return contactAddress; }
    public void setContactAddress(String value) { contactAddress = value; }
    public LeadSource getSource() { return source; }
    public void setSource(LeadSource value) { source = value; }
    public Integer getInterestedModelId() { return interestedModelId; }
    public void setInterestedModelId(Integer value) { interestedModelId = value; }
    public LeadStatus getStatus() { return status; }
    public void setStatus(LeadStatus value) { status = value; }
    public BigDecimal getAiScore() { return aiScore; }
    public void setAiScore(BigDecimal value) { aiScore = value; }
    public AiClassification getAiClassification() { return aiClassification; }
    public void setAiClassification(AiClassification value) { aiClassification = value; }
    public String getAiScoringStatus() { return aiScoringStatus; }
    public String getAiModelVersion() { return aiModelVersion; }
    public OffsetDateTime getAiScoredAt() { return aiScoredAt; }
    public void recordInitialScoring(com.mekong.sales.client.LeadScoringResult result, OffsetDateTime scoredAt) {
        boolean validScored = result != null
                && result.status() == com.mekong.sales.client.LeadScoringResult.Status.SCORED
                && result.score() != null
                && result.score().signum() >= 0
                && result.score().compareTo(new BigDecimal("100.00")) <= 0
                && result.temperature() != null
                && result.modelVersion() != null
                && !result.modelVersion().isBlank();
        if (validScored) {
            aiScoringStatus = com.mekong.sales.client.LeadScoringResult.Status.SCORED.name();
            aiModelVersion = result.modelVersion();
            aiScoredAt = scoredAt;
            aiScore = result.score();
            aiClassification = result.temperature();
        } else {
            aiScoringStatus = (result == null || result.status() == null
                    || result.status() == com.mekong.sales.client.LeadScoringResult.Status.SCORED)
                    ? com.mekong.sales.client.LeadScoringResult.Status.INVALID_RESPONSE.name()
                    : result.status().name();
            aiModelVersion = null;
            aiScoredAt = null;
        }
    }

    /** Applies a validated SCORED rescoring result; never overwrites an existing score on AI failure. */
    public boolean applyRescoring(com.mekong.sales.client.LeadScoringResult result, OffsetDateTime scoredAt) {
        if (result == null
                || result.status() != com.mekong.sales.client.LeadScoringResult.Status.SCORED
                || result.score() == null
                || result.score().signum() < 0
                || result.score().compareTo(new BigDecimal("100.00")) > 0
                || result.temperature() == null
                || result.modelVersion() == null
                || result.modelVersion().isBlank()) {
            return false;
        }
        aiScoringStatus = com.mekong.sales.client.LeadScoringResult.Status.SCORED.name();
        aiModelVersion = result.modelVersion();
        aiScoredAt = scoredAt;
        aiScore = result.score();
        aiClassification = result.temperature();
        return true;
    }
    public OffsetDateTime getLastContactDate() { return lastContactDate; }
    public void setLastContactDate(OffsetDateTime value) { lastContactDate = value; }
    public OffsetDateTime getNextFollowUpDate() { return nextFollowUpDate; }
    public void setNextFollowUpDate(OffsetDateTime value) { nextFollowUpDate = value; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }
}
