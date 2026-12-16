package com.mekong.sales.entity;

import com.fasterxml.jackson.databind.JsonNode;
import com.mekong.sales.client.WorkshopSummarySnapshot;
import jakarta.persistence.*;
import java.time.OffsetDateTime;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import org.springframework.data.domain.Persistable;

@Entity
@Table(name = "pre_delivery_accessory_operations", schema = "public")
public class PreDeliveryAccessoryOperation implements Persistable<UUID> {
    @Id
    @Column(name = "operation_id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "sales_request_id", nullable = false, updatable = false)
    private UUID salesRequestId;

    @Column(name = "request_version", nullable = false, updatable = false)
    private int requestVersion;

    @Enumerated(EnumType.STRING)
    @Column(name = "operation_type", nullable = false, length = 24, updatable = false)
    private PreDeliveryOperationType operationType;

    @Column(name = "idempotency_key", length = 128, updatable = false)
    private String idempotencyKey;

    @Column(name = "payload_hash", nullable = false, length = 80, updatable = false)
    private String payloadHash;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "request_payload", nullable = false, columnDefinition = "jsonb", updatable = false)
    private JsonNode requestPayload;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 24)
    private PreDeliveryOperationStatus status = PreDeliveryOperationStatus.PENDING_DISPATCH;

    @Column(name = "http_status")
    private Integer httpStatus;

    @Column(name = "error_code", length = 64)
    private String errorCode;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "response_snapshot", columnDefinition = "jsonb")
    private WorkshopSummarySnapshot responseSnapshot;

    @Column(name = "created_by", nullable = false, updatable = false)
    private UUID createdBy;

    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "created_at", nullable = false, insertable = false, updatable = false, columnDefinition = "TIMESTAMPTZ")
    private OffsetDateTime createdAt;

    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "updated_at", nullable = false, insertable = false, updatable = false, columnDefinition = "TIMESTAMPTZ")
    private OffsetDateTime updatedAt;

    @Transient
    private boolean newEntity = true;

    protected PreDeliveryAccessoryOperation() {
    }

    public PreDeliveryAccessoryOperation(
            UUID id,
            UUID salesRequestId,
            int requestVersion,
            PreDeliveryOperationType operationType,
            String idempotencyKey,
            String payloadHash,
            JsonNode requestPayload,
            UUID createdBy) {
        this.id = id;
        this.salesRequestId = salesRequestId;
        this.requestVersion = requestVersion;
        this.operationType = operationType;
        this.idempotencyKey = idempotencyKey;
        this.payloadHash = payloadHash;
        this.requestPayload = requestPayload;
        this.createdBy = createdBy;
    }

    @PostPersist
    @PostLoad
    void markNotNew() {
        this.newEntity = false;
    }

    @Override
    public boolean isNew() {
        return newEntity;
    }

    @Override
    public UUID getId() { return id; }
    public UUID getSalesRequestId() { return salesRequestId; }
    public int getRequestVersion() { return requestVersion; }
    public PreDeliveryOperationType getOperationType() { return operationType; }
    public String getIdempotencyKey() { return idempotencyKey; }
    public String getPayloadHash() { return payloadHash; }
    public JsonNode getRequestPayload() { return requestPayload; }
    public PreDeliveryOperationStatus getStatus() { return status; }
    public Integer getHttpStatus() { return httpStatus; }
    public String getErrorCode() { return errorCode; }
    public WorkshopSummarySnapshot getResponseSnapshot() { return responseSnapshot; }
    public UUID getCreatedBy() { return createdBy; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }

    public void markSucceeded(int httpStatus, WorkshopSummarySnapshot snapshot) {
        this.status = PreDeliveryOperationStatus.SUCCEEDED;
        this.httpStatus = httpStatus;
        this.errorCode = null;
        this.responseSnapshot = snapshot;
    }

    public void markRetryableFailure(Integer httpStatus, String errorCode) {
        this.status = PreDeliveryOperationStatus.FAILED_RETRYABLE;
        this.httpStatus = httpStatus;
        this.errorCode = errorCode;
    }

    public void markTerminalFailure(Integer httpStatus, String errorCode, WorkshopSummarySnapshot snapshot) {
        this.status = PreDeliveryOperationStatus.FAILED_TERMINAL;
        this.httpStatus = httpStatus;
        this.errorCode = errorCode;
        this.responseSnapshot = snapshot;
    }

    public void markSuperseded(int httpStatus, WorkshopSummarySnapshot snapshot) {
        this.status = PreDeliveryOperationStatus.SUPERSEDED;
        this.httpStatus = httpStatus;
        this.responseSnapshot = snapshot;
    }
}
