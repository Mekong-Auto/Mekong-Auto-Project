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
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@Entity
@Table(name = "receptions")
@Getter
@Setter
@NoArgsConstructor
public class Reception {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "reception_code", nullable = false, unique = true, length = 32)
    private String receptionCode;

    @Column(name = "reception_type", nullable = false, length = 16)
    private String receptionType;

    @Column(name = "appointment_id")
    private UUID appointmentId;

    @Column(nullable = false, length = 17)
    private String vin;

    @Column(name = "customer_id", nullable = false)
    private UUID customerId;

    @Column(nullable = false, length = 16)
    private String status = "CHECKING";

    @Column(name = "check_in_note")
    private String checkInNote;

    @Column(name = "handed_over_by", length = 160)
    private String handedOverBy;

    @Column(name = "safety_warning_flag", nullable = false)
    private boolean safetyWarningFlag;

    @Column(name = "safety_note")
    private String safetyNote;

    @Column(name = "exterior_checklist", columnDefinition = "jsonb", nullable = false)
    @JdbcTypeCode(SqlTypes.JSON)
    private String exteriorChecklist = "[]";

    @Column(name = "interior_note")
    private String interiorNote;

    @Column(name = "odometer_at_reception")
    private Integer odometerAtReception;

    @Column(name = "fuel_level", length = 16)
    private String fuelLevel;

    @Column(name = "additional_damage_note")
    private String additionalDamageNote;

    @Column(name = "preliminary_symptoms")
    private String preliminarySymptoms;

    @Column(name = "preliminary_findings")
    private String preliminaryFindings;

    @Column(name = "preliminary_checks", columnDefinition = "text[]")
    @JdbcTypeCode(SqlTypes.ARRAY)
    private List<String> preliminaryChecks;

    @Column(name = "inspection_package_code", length = 32)
    private String inspectionPackageCode;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "inspection_system_codes", nullable = false, columnDefinition = "jsonb")
    private String inspectionSystemCodes = "[]";

    @Column(name = "diagnosed_by", length = 128)
    private String diagnosedBy;

    @Column(name = "diagnosed_at")
    private LocalDateTime diagnosedAt;

    @Column(name = "created_by", nullable = false, length = 128)
    private String createdBy;

    @Column(name = "customer_acknowledged", nullable = false)
    private boolean customerAcknowledged;

    @Column(name = "customer_acknowledged_by", length = 128)
    private String customerAcknowledgedBy;

    @Column(name = "customer_acknowledged_at")
    private LocalDateTime customerAcknowledgedAt;

    @Column(name = "received_at")
    private LocalDateTime receivedAt;

    @Column(name = "received_by", length = 128)
    private String receivedBy;

    @Column(name = "cancelled_at")
    private LocalDateTime cancelledAt;

    @Column(name = "cancelled_by", length = 128)
    private String cancelledBy;

    @Column(name = "cancellation_reason", length = 1000)
    private String cancellationReason;

    @Column(name = "vehicle_updated_at")
    private LocalDateTime vehicleUpdatedAt;

    @Column(name = "vehicle_updated_by", length = 128)
    private String vehicleUpdatedBy;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;
}
