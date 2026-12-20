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

import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "qc_inspections")
@Data
@NoArgsConstructor
@AllArgsConstructor
public class QcInspection {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "qc_id")
    private UUID id;

    @Column(name = "job_card_id", nullable = false)
    private UUID jobCardId;

    @Column(name = "inspector_id", nullable = false)
    private UUID inspectorId;

    @Column(name = "test_drive_required", nullable = false)
    private Boolean testDriveRequired = false;

    @Column(name = "checklist_items", nullable = false, columnDefinition = "text")
    @JdbcTypeCode(SqlTypes.JSON)
    private String checklistItems;

    @Column(nullable = false, length = 8)
    private String result;

    @Column(name = "failure_reason", length = 1000)
    private String failureReason;

    @Column(name = "inspected_at", nullable = false)
    private LocalDateTime inspectedAt;

    @jakarta.persistence.Transient
    private String jobCardStatus;
}
