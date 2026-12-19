package com.mekong.workshop.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "warranty_returned_parts")
@Data
@NoArgsConstructor
@AllArgsConstructor
public class WarrantyReturnedPart {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "warranty_claim_id")
    private Long warrantyClaimId;

    @Column(name = "job_card_id")
    private UUID jobCardId;

    @Column(name = "part_number", nullable = false, length = 64)
    private String partNumber;

    @Column(name = "part_name", nullable = false, length = 255)
    private String partName;

    @Column(nullable = false)
    private Integer quantity;

    @Column(name = "return_status", nullable = false, length = 32)
    private String returnStatus = "PENDING_RETURN";

    @Column(name = "tracking_number", length = 120)
    private String trackingNumber;

    @Column(length = 1000)
    private String note;

    @Column(name = "handled_by", length = 255)
    private String handledBy;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt;
}
