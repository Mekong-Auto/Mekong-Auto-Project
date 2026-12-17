package com.mekong.workshop.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "workshop_pre_delivery_accessory_operations")
@Getter
@Setter
@NoArgsConstructor
public class PreDeliveryAccessoryOperation {
    @Id
    @Column(name = "operation_id", nullable = false)
    private UUID operationId;

    @Column(name = "sales_request_id", nullable = false)
    private UUID salesRequestId;

    @Column(name = "request_version", nullable = false)
    private Integer requestVersion;

    @Column(name = "operation_type", nullable = false, length = 24)
    private String operationType;

    @Column(name = "idempotency_key", nullable = false, length = 128)
    private String idempotencyKey;

    @Column(name = "full_payload_hash", nullable = false, length = 80)
    private String fullPayloadHash;

    @Column(name = "http_status", nullable = false)
    private Integer httpStatus;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "response_snapshot", nullable = false, columnDefinition = "jsonb")
    private String responseSnapshot;

    @Column(name = "created_at", nullable = false, columnDefinition = "timestamptz")
    private OffsetDateTime createdAt;
}
