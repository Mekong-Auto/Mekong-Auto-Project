package com.mekong.workshop.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "inspection_report_items")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class InspectionReportItem {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "report_item_id")
    private UUID id;

    @Column(name = "inspection_report_id", nullable = false)
    private UUID inspectionReportId;

    @Column(name = "system_group_code", nullable = false, length = 32)
    private String systemGroupCode;

    @Column(name = "item_code", length = 64)
    private String itemCode;

    @Column(name = "item_name", nullable = false, length = 255)
    private String itemName;

    @Column(nullable = false, length = 16)
    private String status = "NOT_CHECKED";

    @Column
    private String findings;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false, columnDefinition = "jsonb")
    private String measurements = "{}";

    @Column(name = "assigned_technician_id")
    private UUID assignedTechnicianId;

    @Column(name = "submitted_by")
    private UUID submittedBy;

    @Column(name = "submitted_at")
    private LocalDateTime submittedAt;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;
}
