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
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;
import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.mekong.workshop.util.VietnamLocalDateTimeSerializer;

@Entity
@Table(name = "job_cards")
@Data
@NoArgsConstructor
@AllArgsConstructor
public class JobCard {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "job_card_id")
    private UUID id;

    @Column(name = "job_card_number", nullable = false, unique = true)
    private String jobCardNumber;

    @Column(name = "appointment_id", unique = true)
    private UUID appointmentId;

    @Column(name = "reception_id")
    private UUID receptionId;

    @Column(name = "vehicle_variant_id")
    private Long vehicleVariantId;

    @Column(nullable = false, length = 17)
    private String vin;

    @Column(name = "customer_id", nullable = false)
    private UUID customerId;

    @Column(name = "service_advisor_id", nullable = false)
    private UUID serviceAdvisorId;

    @Column(name = "foreman_id", nullable = false)
    private UUID foremanId;

    @Column(name = "intake_odometer", nullable = false)
    private Integer intakeOdometer;

    @Column(name = "fuel_level", nullable = false, length = 16)
    private String fuelLevel;

    @Column(name = "intake_images", nullable = false, columnDefinition = "text")
    private String intakeImages = "[]";

    @Column(name = "initial_symptoms", nullable = false)
    private String initialSymptoms;

    @Column(name = "service_type", nullable = false, length = 24)
    private String serviceType;

    @Column(nullable = false, length = 24)
    private String status;

    @Column(name = "start_time")
    @JsonSerialize(using = VietnamLocalDateTimeSerializer.class)
    private LocalDateTime startTime;

    @Column(name = "end_time")
    @JsonSerialize(using = VietnamLocalDateTimeSerializer.class)
    private LocalDateTime endTime;

    @Column(name = "promised_at")
    @JsonSerialize(using = VietnamLocalDateTimeSerializer.class)
    private LocalDateTime promisedAt;

    @Column(name = "primary_bay_id")
    private Short primaryBayId;

    @Column(name = "lead_technician_id")
    private UUID leadTechnicianId;

    @Column(name = "helper_technician_id")
    private UUID helperTechnicianId;

    @Column(name = "handed_off_at")
    @JsonSerialize(using = VietnamLocalDateTimeSerializer.class)
    private LocalDateTime handedOffAt;

    @Column(name = "handed_off_by")
    private UUID handedOffBy;

    @Column(nullable = false, length = 24)
    private String resolution = "PENDING";

    @Column(name = "inspection_package_code", length = 32)
    private String inspectionPackageCode;

    @Column(name = "inspection_system_codes", nullable = false, columnDefinition = "jsonb")
    @JdbcTypeCode(SqlTypes.JSON)
    private String inspectionSystemCodes = "[]";

    @Column(name = "inspection_fee_quoted", precision = 15, scale = 2)
    private BigDecimal inspectionFeeQuoted;

    @Column(name = "inspection_fee_payable", precision = 15, scale = 2)
    private BigDecimal inspectionFeePayable;

    @Column(name = "inspection_fee_collected_at")
    private LocalDateTime inspectionFeeCollectedAt;

    @Column(name = "billing_mode", nullable = false, length = 24)
    private String billingMode = "CUSTOMER_PAY";

    @Column(name = "recall_campaign_id")
    private UUID recallCampaignId;

    @Column(name = "recall_campaign_vin_id")
    private UUID recallCampaignVinId;

    @Column(name = "warranty_claim_id")
    private Long warrantyClaimId;

    @jakarta.persistence.Transient
    private Boolean warrantyOverride;

    @jakarta.persistence.Transient
    private String warrantyOverrideReason;

    @Column(name = "cancelled_reason", length = 1000)
    private String cancelledReason;

    @Column(name = "created_at", nullable = false)
    @JsonSerialize(using = VietnamLocalDateTimeSerializer.class)
    private LocalDateTime createdAt;
}
