package com.mekong.workshop.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.mekong.workshop.util.VietnamLocalDateTimeSerializer;
import java.util.UUID;

@Entity
@Table(name = "service_quotations")
@Data
@NoArgsConstructor
@AllArgsConstructor
public class ServiceQuotation {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "quotation_id")
    private UUID id;

    @Column(name = "job_card_id", nullable = false)
    private UUID jobCardId;

    @Column(name = "total_labor_cost", nullable = false)
    private BigDecimal totalLaborCost;

    @Column(name = "total_parts_cost", nullable = false)
    private BigDecimal totalPartsCost;

    @Column(name = "total_inspection_fee", nullable = false, precision = 15, scale = 2)
    private BigDecimal totalInspectionFee = BigDecimal.ZERO;

    @Column(name = "tax_rate", nullable = false, precision = 5, scale = 2)
    private BigDecimal taxRate;

    @Column(name = "tax_amount", nullable = false)
    private BigDecimal taxAmount;

    @Column(name = "grand_total", nullable = false)
    private BigDecimal grandTotal;

    @Column(name = "customer_approved_at")
    @JsonSerialize(using = VietnamLocalDateTimeSerializer.class)
    private LocalDateTime customerApprovedAt;

    @Column(name = "approved_by")
    private UUID approvedBy;

    @Column(name = "approval_channel", length = 16)
    private String approvalChannel;

    @Column(name = "approved_at")
    @JsonSerialize(using = VietnamLocalDateTimeSerializer.class)
    private LocalDateTime approvedAt;

    @Column(name = "sent_at")
    @JsonSerialize(using = VietnamLocalDateTimeSerializer.class)
    private LocalDateTime sentAt;

    @Column(name = "parts_reserved_at")
    @JsonSerialize(using = VietnamLocalDateTimeSerializer.class)
    private LocalDateTime partsReservedAt;

    @Column(name = "created_at")
    @JsonSerialize(using = VietnamLocalDateTimeSerializer.class)
    private LocalDateTime createdAt;

    @Column(name = "updated_at")
    @JsonSerialize(using = VietnamLocalDateTimeSerializer.class)
    private LocalDateTime updatedAt;

    @Column(name = "customer_rejected_at")
    @JsonSerialize(using = VietnamLocalDateTimeSerializer.class)
    private LocalDateTime customerRejectedAt;

    @Column(name = "is_current", nullable = false)
    private boolean current = true;

    @Column(name = "parts_items", columnDefinition = "jsonb")
    @JdbcTypeCode(SqlTypes.JSON)
    private String partsItems = "[]";

    @Column(name = "rejection_reason", length = 1000)
    private String rejectionReason;

    @Column(name = "quotation_version", nullable = false)
    private Integer quotationVersion = 1;

    @Column(nullable = false, length = 24)
    private String status = "DRAFT";

    @PrePersist
    void ensureTaxRate() {
        if (taxRate == null) {
            taxRate = new BigDecimal("0.10");
        }
    }
}
