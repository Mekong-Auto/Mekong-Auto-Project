package com.mekong.sales.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "sales_contracts", schema = "public")
public class SalesContract {
    @Id @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name="contract_id", nullable=false, updatable=false)
    private UUID id;

    @Column(name="contract_number", nullable=false, length=32, updatable=false)
    private String contractNumber;

    @Column(name="quotation_id", updatable=false)
    private UUID quotationId;

    @Column(name="lead_id", nullable=false, updatable=false)
    private UUID leadId;

    @Column(name="customer_id", nullable=false, updatable=false)
    private UUID customerId;

    @Column(name="sales_staff_id", nullable=false, updatable=false)
    private UUID salesStaffId;

    @Column(name="vin", nullable=false, length=17)
    private String vin;

    @Transient
    private BigDecimal vehiclePrice;

    @Transient
    private BigDecimal accessoryTotal;

    @Transient
    private BigDecimal serviceFeeTotal;

    @Transient
    private BigDecimal onBehalfTotal;

    @Column(name="total_price", nullable=false, precision=15, scale=2)
    private BigDecimal totalPrice;

    @Column(name="paid_amount", nullable=false, precision=15, scale=2)
    private BigDecimal paidAmount;

    @Transient
    private ContractPaymentMethod paymentMethod;

    @Enumerated(EnumType.STRING)
    @Column(name="contract_status", nullable=false, length=20)
    private ContractStatus contractStatus;

    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name="created_at", nullable=false, insertable=false, updatable=false, columnDefinition="TIMESTAMPTZ")
    private OffsetDateTime createdAt;

    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name="updated_at", nullable=false, insertable=false, updatable=false, columnDefinition="TIMESTAMPTZ")
    private OffsetDateTime updatedAt;

    @Transient
    private OffsetDateTime cancelledAt;

    @Transient
    private String cancelReason;
    @Column(name = "reservation_id")
    private UUID reservationId;
    @Column(name = "payment_method_expected", nullable = false, length = 20)
    @Enumerated(EnumType.STRING)
    private ExpectedPaymentMethod paymentMethodExpected = ExpectedPaymentMethod.BANK_TRANSFER;
    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "signed_at")
    private OffsetDateTime signedAt;
    @Column(name = "pdi_passed_snapshot", nullable = false)
    private boolean pdiPassedSnapshot;

    public enum ExpectedPaymentMethod { CASH, BANK_TRANSFER, FINANCING, OTHER }

    protected SalesContract() { }

    public SalesContract(String number, UUID quotationId, UUID leadId, UUID customerId, UUID staffId,
            ContractPaymentMethod paymentMethod, BigDecimal vehiclePrice, BigDecimal serviceFeeTotal,
            BigDecimal onBehalfTotal, BigDecimal totalPrice) {
        this.contractNumber = number;
        this.quotationId = quotationId;
        this.leadId = leadId;
        this.customerId = customerId;
        this.salesStaffId = staffId;
        this.paymentMethod = paymentMethod;
        this.vehiclePrice = vehiclePrice;
        this.serviceFeeTotal = serviceFeeTotal;
        this.onBehalfTotal = onBehalfTotal;
        this.totalPrice = totalPrice;
        this.accessoryTotal = new BigDecimal("0.00");
        this.paidAmount = new BigDecimal("0.00");
        this.contractStatus = ContractStatus.DRAFT;
    }

    public UUID getId() { return id; }
    public String getContractNumber() { return contractNumber; }
    public UUID getQuotationId() { return quotationId; }
    public UUID getLeadId() { return leadId; }
    public UUID getCustomerId() { return customerId; }
    public UUID getSalesStaffId() { return salesStaffId; }
    public String getVin() { return vin; }
    public BigDecimal getVehiclePrice() { return vehiclePrice; }
    public BigDecimal getAccessoryTotal() { return accessoryTotal; }
    public BigDecimal getServiceFeeTotal() { return serviceFeeTotal; }
    public BigDecimal getOnBehalfTotal() { return onBehalfTotal; }
    public BigDecimal getTotalPrice() { return totalPrice; }
    public BigDecimal getPaidAmount() { return paidAmount; }
    public ContractPaymentMethod getPaymentMethod() { return paymentMethod; }
    public ContractStatus getContractStatus() { return contractStatus; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }
    public OffsetDateTime getCancelledAt() { return cancelledAt; }
    public String getCancelReason() { return cancelReason; }
    public void changePaymentMethod(ContractPaymentMethod value, OffsetDateTime time) {
        this.paymentMethod = value;
        this.updatedAt = time;
    }

    public void cancel(String reason, OffsetDateTime time) {
        this.contractStatus = ContractStatus.CANCELLED;
        this.cancelledAt = time;
        this.cancelReason = reason;
        this.updatedAt = time;
    }
}
