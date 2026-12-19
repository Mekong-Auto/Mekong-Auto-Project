package com.mekong.workshop.entity;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.mekong.workshop.config.VietnamLocalDateTimeSerializer;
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
import java.time.OffsetDateTime;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "warranty_claims")
@Data
@NoArgsConstructor
@AllArgsConstructor
public class WarrantyClaim {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String vin;

    @Column(name = "customer_name")
    private String customerName;

    @Column(name = "issue_description", columnDefinition = "text")
    private String issueDescription;

    private String status;

    @Column(name = "claim_date")
    @JsonSerialize(using = VietnamLocalDateTimeSerializer.class)
    private LocalDateTime claimDate;

    @Column(name = "evidence_images", columnDefinition = "jsonb", nullable = false)
    @JdbcTypeCode(SqlTypes.JSON)
    private String evidenceImages = "[]";

    @Column(name = "job_card_id")
    private java.util.UUID jobCardId;

    @Column(name = "status_updated_by", length = 255)
    private String statusUpdatedBy;

    @Column(name = "status_updated_at")
    @JsonSerialize(using = VietnamLocalDateTimeSerializer.class)
    private LocalDateTime statusUpdatedAt;

    @Column(name = "status_reason", length = 1000)
    private String statusReason;

    @Column(name = "oem_ref", length = 120)
    private String oemRef;

    @Column(name = "approved_amount", precision = 15, scale = 2)
    private java.math.BigDecimal approvedAmount;

    @Column(name = "paid_at")
    private OffsetDateTime paidAt;

    @Column(name = "oem_submitted_at")
    private OffsetDateTime oemSubmittedAt;

    @Column(name = "claim_type", length = 24, nullable = false)
    private String claimType = "WARRANTY";

    @Column(name = "claimed_amount", precision = 15, scale = 2)
    private java.math.BigDecimal claimedAmount;

    @Column(name = "labor_amount", precision = 15, scale = 2)
    private java.math.BigDecimal laborAmount;

    @Column(name = "parts_amount", precision = 15, scale = 2)
    private java.math.BigDecimal partsAmount;
}
