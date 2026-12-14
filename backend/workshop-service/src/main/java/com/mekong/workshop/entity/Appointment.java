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

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;
import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.mekong.workshop.util.VietnamLocalDateTimeSerializer;

@Entity
@Table(name = "service_appointments")
@Data
@NoArgsConstructor
@AllArgsConstructor
public class Appointment {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "appointment_id")
    private UUID id;

    @Column(nullable = false, length = 17)
    private String vin;

    @Column(name = "customer_id", nullable = false)
    private UUID customerId;

    @Column(name = "service_advisor_id")
    private UUID serviceAdvisorId;

    @Column(name = "scheduled_time", nullable = false)
    @JsonSerialize(using = VietnamLocalDateTimeSerializer.class)
    private LocalDateTime appointmentDate;

    @Column(name = "mileage_milestone")
    private Integer mileageMilestone;

    @Column(name = "appointment_type", nullable = false, length = 24)
    private String serviceType;

    @Column(name = "request_mode", length = 24)
    private String requestMode;

    @Column(nullable = false, length = 24)
    private String status;

    @Column
    private String note;

    @Column(name = "license_plate", length = 16)
    private String licensePlate;

    @Column(name = "appointment_code", length = 32, unique = true)
    private String appointmentCode;

    @Column(name = "checked_in_at")
    @JsonSerialize(using = VietnamLocalDateTimeSerializer.class)
    private LocalDateTime checkedInAt;

    @Column(name = "early_minutes")
    private Integer earlyMinutes;

    @Column(name = "late_minutes")
    private Integer lateMinutes;

    @Column(name = "punctuality_status", length = 16)
    private String punctualityStatus;

    @Column(name = "estimated_duration_minutes", nullable = false)
    private Integer estimatedDurationMinutes = 30;

    @Column(name = "inspection_package_code", length = 32)
    private String inspectionPackageCode;

    @org.hibernate.annotations.JdbcTypeCode(org.hibernate.type.SqlTypes.JSON)
    @Column(name = "inspection_system_codes", nullable = false, columnDefinition = "jsonb")
    private String inspectionSystemCodes = "[]";
}
