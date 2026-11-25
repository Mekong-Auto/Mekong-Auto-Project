package com.mekong.sales.entity;

import com.fasterxml.jackson.databind.JsonNode;
import com.mekong.sales.dto.request.HandoverDetails;
import jakarta.persistence.*;
import java.time.OffsetDateTime;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "vehicle_handovers", schema = "public")
public class VehicleHandover {
    @Id @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "handover_id", nullable = false, updatable = false)
    private UUID id;
    @Column(name = "contract_id", nullable = false, updatable = false)
    private UUID contractId;
    @Column(nullable = false, length = 17, updatable = false)
    private String vin;
    @Column(name = "sales_staff_id", nullable = false, updatable = false)
    private UUID salesStaffId;
    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "handover_date", nullable = false)
    private OffsetDateTime handoverDate;
    @Column(name = "odometer_reading", nullable = false)
    private int odometerReading;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "checklist_result", nullable = false, columnDefinition = "jsonb")
    private JsonNode checklistResult;
    @Column(name = "customer_signature_url", nullable = false, columnDefinition = "text")
    private String customerSignatureUrl;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private HandoverStatus status = HandoverStatus.DRAFT;
    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "created_at", nullable = false, insertable = false, updatable = false)
    private OffsetDateTime createdAt;
    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "updated_at", nullable = false, insertable = false, updatable = false)
    private OffsetDateTime updatedAt;

    protected VehicleHandover() { }

    public VehicleHandover(SalesContract contract, HandoverDetails details) {
        contractId = contract.getId();
        vin = contract.getVin();
        salesStaffId = contract.getSalesStaffId();
        update(details);
    }

    public void update(HandoverDetails details) {
        handoverDate = details.handoverDate();
        odometerReading = details.odometerReading();
        checklistResult = details.checklistResult();
        customerSignatureUrl = details.customerSignatureUrl();
    }

    public HandoverDetails details() {
        return new HandoverDetails(handoverDate, odometerReading, checklistResult, customerSignatureUrl);
    }

    public void complete() { status = HandoverStatus.COMPLETED; }
    public UUID getId() { return id; }
    public UUID getContractId() { return contractId; }
    public String getVin() { return vin; }
    public UUID getSalesStaffId() { return salesStaffId; }
    public HandoverStatus getStatus() { return status; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }
}
