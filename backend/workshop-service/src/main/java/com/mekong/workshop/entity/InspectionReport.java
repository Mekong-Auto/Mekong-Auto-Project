package com.mekong.workshop.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "inspection_reports")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class InspectionReport {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "inspection_report_id")
    private UUID id;

    @Column(name = "job_card_id", nullable = false)
    private UUID jobCardId;

    @Column(name = "inspection_package_code", nullable = false, length = 32)
    private String inspectionPackageCode;

    @Column(nullable = false, length = 24)
    private String status = "DRAFT";

    @Column(name = "submitted_by")
    private UUID submittedBy;

    @Column(name = "submitted_at")
    private LocalDateTime submittedAt;

    @Column(name = "foreman_accepted_by")
    private UUID foremanAcceptedBy;

    @Column(name = "foreman_accepted_at")
    private LocalDateTime foremanAcceptedAt;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;
}
