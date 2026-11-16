package com.mekong.workshop.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;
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

    @Column(name = "tax_amount", nullable = false)
    private BigDecimal taxAmount;

    @Column(name = "grand_total", nullable = false)
    private BigDecimal grandTotal;

    @Column(name = "customer_approved_at")
    private LocalDateTime customerApprovedAt;

    @Column(name = "parts_items", columnDefinition = "jsonb")
    @JdbcTypeCode(SqlTypes.JSON)
    private String partsItems = "[]";

    @Column(name = "rejection_reason", length = 1000)
    private String rejectionReason;

    @Column(name = "quotation_version", nullable = false)
    private Integer quotationVersion = 1;

    @Column(nullable = false, length = 24)
    private String status = "DRAFT";
}
