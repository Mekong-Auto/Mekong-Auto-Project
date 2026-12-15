package com.mekong.workshop.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "service_request_items")
@Getter
@Setter
@NoArgsConstructor
public class ServiceRequestItem {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "reception_id", nullable = false)
    private UUID receptionId;

    @Column(name = "item_type", nullable = false, length = 24)
    private String itemType;

    @Column(name = "item_code", length = 64)
    private String itemCode;

    @Column(name = "name_snapshot", nullable = false, length = 160)
    private String nameSnapshot;

    @Column
    private String description;

    @Column(name = "diagnosis_status", nullable = false, length = 16)
    private String diagnosisStatus = "NOT_STARTED";

    @Column(name = "diagnosis_note")
    private String diagnosisNote;

    @Column(name = "approval_status", nullable = false, length = 20)
    private String approvalStatus = "PENDING_APPROVAL";

    @Column(name = "approval_origin", nullable = false, length = 24)
    private String approvalOrigin = "RECEPTION_ADDON";

    @Column(name = "repair_authorized", nullable = false)
    private boolean repairAuthorized;

    @Column(name = "approval_reason", length = 1000)
    private String approvalReason;

    @Column(name = "approved_by", length = 128)
    private String approvedBy;

    @Column(name = "approved_at")
    private LocalDateTime approvedAt;

    @Column(name = "created_at", nullable = false, insertable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false, insertable = false)
    private LocalDateTime updatedAt;
}
