package com.mekong.sales.entity;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.util.UUID;
import java.time.OffsetDateTime;
import org.hibernate.annotations.Generated;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.generator.EventType;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "sales_quotations", schema = "public")
public class SalesQuotation {
    @Id @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "quotation_id", nullable = false, updatable = false)
    private UUID id;
    @Column(name = "lead_id", nullable = false, updatable = false)
    private UUID leadId;
    @Column(name = "sales_staff_id", nullable = false, updatable = false)
    private UUID salesStaffId;
    @Column(name = "variant_id", nullable = false)
    private Integer variantId;
    @Column(name = "base_price", nullable = false, precision = 15, scale = 2)
    private BigDecimal basePrice;
    @Column(name = "discount_amount", nullable = false, precision = 15, scale = 2)
    private BigDecimal discountAmount;
    @Column(name = "registration_fee_estimated", nullable = false, precision = 15, scale = 2)
    private BigDecimal registrationFeeEstimated;
    @Column(name = "insurance_estimated", nullable = false, precision = 15, scale = 2)
    private BigDecimal insuranceEstimated;
    @Column(name = "total_amount", nullable = false, precision = 15, scale = 2)
    private BigDecimal totalAmount;
    @Column(name = "requires_manager_approval", nullable = false)
    private boolean requiresManagerApproval;
    @Enumerated(EnumType.STRING)
    @Column(name = "approval_status", nullable = false, length = 16)
    private QuotationApprovalStatus approvalStatus;
    @Generated(event = EventType.INSERT) @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name="created_at", nullable=false, insertable=false, updatable=false, columnDefinition="TIMESTAMPTZ")
    private OffsetDateTime createdAt;
    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name="updated_at", nullable=false, insertable=false, updatable=false, columnDefinition="TIMESTAMPTZ")
    private OffsetDateTime updatedAt;
    @Column(name = "quotation_code", length = 50, updatable = false)
    private String quotationCode;
    @Column(name = "version_no", nullable = false, updatable = false)
    private int versionNo = 1;
    @Column(name = "accessories_amount", nullable = false, precision = 15, scale = 2)
    private BigDecimal accessoriesAmount = new BigDecimal("0.00");
    @Column(name = "approved_by_manager_id")
    private UUID approvedByManagerId;
    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "approved_at")
    private OffsetDateTime approvedAt;
    @Column(name = "rejection_reason", length = 500)
    private String rejectionReason;

    @Column(name = "revision_note", length = 500)
    private String revisionNote;
    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "valid_until")
    private OffsetDateTime validUntil;
    @Column(name = "promotion_id")
    private UUID promotionId;
    @Column(name = "promotion_code_snapshot", length = 50)
    private String promotionCodeSnapshot;
    @Column(name = "promotion_discount_amount", nullable = false, precision = 15, scale = 2)
    private BigDecimal promotionDiscountAmount = new BigDecimal("0.00");
    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "promotion_applied_at")
    private OffsetDateTime promotionAppliedAt;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "promotion_snapshot", columnDefinition = "jsonb")
    private JsonNode promotionSnapshot;

    public UUID getId() { return id; }
    public UUID getLeadId() { return leadId; }
    public void setLeadId(UUID value) { leadId = value; }
    public UUID getSalesStaffId() { return salesStaffId; }
    public void setSalesStaffId(UUID value) { salesStaffId = value; }
    public Integer getVariantId() { return variantId; }
    public void setVariantId(Integer value) { variantId = value; }
    public BigDecimal getBasePrice() { return basePrice; }
    public void setBasePrice(BigDecimal value) { basePrice = value; }
    public BigDecimal getDiscountAmount() { return discountAmount; }
    public void setDiscountAmount(BigDecimal value) { discountAmount = value; }
    public BigDecimal getRegistrationFeeEstimated() { return registrationFeeEstimated; }
    public void setRegistrationFeeEstimated(BigDecimal value) { registrationFeeEstimated = value; }
    public BigDecimal getInsuranceEstimated() { return insuranceEstimated; }
    public void setInsuranceEstimated(BigDecimal value) { insuranceEstimated = value; }
    public BigDecimal getTotalAmount() { return totalAmount; }
    public void setTotalAmount(BigDecimal value) { totalAmount = value; }
    public boolean isRequiresManagerApproval() { return requiresManagerApproval; }
    public void setRequiresManagerApproval(boolean value) { requiresManagerApproval = value; }
    public QuotationApprovalStatus getApprovalStatus() { return approvalStatus; }
    public void setApprovalStatus(QuotationApprovalStatus value) { approvalStatus = value; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }
    public String getQuotationCode() { return quotationCode; }
    public void setQuotationCode(String value) { quotationCode = value; }
    public int getVersionNo() { return versionNo; }
    public BigDecimal getAccessoriesAmount() { return accessoriesAmount; }
    public void setAccessoriesAmount(BigDecimal value) { accessoriesAmount = value; }
    public UUID getApprovedByManagerId() { return approvedByManagerId; }
    public void setApprovedByManagerId(UUID value) { approvedByManagerId = value; }
    public OffsetDateTime getApprovedAt() { return approvedAt; }
    public void setApprovedAt(OffsetDateTime value) { approvedAt = value; }
    public String getRejectionReason() { return rejectionReason; }
    public void setRejectionReason(String value) { rejectionReason = value; }
    public String getRevisionNote() { return revisionNote; }
    public void setRevisionNote(String value) { revisionNote = value; }
    public OffsetDateTime getValidUntil() { return validUntil; }
    public void setValidUntil(OffsetDateTime value) { validUntil = value; }
    public UUID getPromotionId() { return promotionId; }
    public void setPromotionId(UUID value) { promotionId = value; }
    public String getPromotionCodeSnapshot() { return promotionCodeSnapshot; }
    public void setPromotionCodeSnapshot(String value) { promotionCodeSnapshot = value; }
    public BigDecimal getPromotionDiscountAmount() { return promotionDiscountAmount; }
    public void setPromotionDiscountAmount(BigDecimal value) { promotionDiscountAmount = value; }
    public OffsetDateTime getPromotionAppliedAt() { return promotionAppliedAt; }
    public void setPromotionAppliedAt(OffsetDateTime value) { promotionAppliedAt = value; }
    public JsonNode getPromotionSnapshot() { return promotionSnapshot; }
    public void setPromotionSnapshot(JsonNode value) { promotionSnapshot = value; }
}
