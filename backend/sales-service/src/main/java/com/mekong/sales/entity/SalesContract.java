package com.mekong.sales.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.Map;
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

    @Column(name="vin", nullable=false, length=17, updatable=false)
    private String vin;

    @Column(name="total_price", nullable=false, precision=15, scale=2)
    private BigDecimal totalPrice;

    @Column(name="paid_amount", nullable=false, precision=15, scale=2)
    private BigDecimal paidAmount;

    @Enumerated(EnumType.STRING)
    @Column(name="contract_status", nullable=false, length=20)
    private ContractStatus contractStatus;

    @Enumerated(EnumType.STRING)
    @Column(name="workflow_status", nullable=false, length=40)
    private ContractWorkflowStatus workflowStatus = ContractWorkflowStatus.DRAFT;

    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name="created_at", nullable=false, insertable=false, updatable=false, columnDefinition="TIMESTAMPTZ")
    private OffsetDateTime createdAt;

    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name="updated_at", nullable=false, insertable=false, updatable=false, columnDefinition="TIMESTAMPTZ")
    private OffsetDateTime updatedAt;

    @Column(name = "reservation_id", updatable = false)
    private UUID reservationId;
    @Column(name = "payment_method_expected", nullable = false, length = 20)
    @Enumerated(EnumType.STRING)
    private ContractPaymentMethod paymentMethodExpected = ContractPaymentMethod.BANK_TRANSFER;
    @JdbcTypeCode(SqlTypes.TIMESTAMP_WITH_TIMEZONE)
    @Column(name = "signed_at")
    private OffsetDateTime signedAt;
    @Column(name = "pdi_passed_snapshot", nullable = false)
    private boolean pdiPassedSnapshot;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "print_supplement", columnDefinition = "jsonb")
    private Map<String, String> printSupplement;

    protected SalesContract() { }

    public SalesContract(String number, VinReservation reservation, UUID customerId,
            ContractPaymentMethod paymentMethodExpected, BigDecimal totalPrice) {
        this.contractNumber = number;
        this.quotationId = reservation.getQuotationId();
        this.reservationId = reservation.getId();
        this.leadId = reservation.getLeadId();
        this.customerId = customerId;
        this.salesStaffId = reservation.getSalesStaffId();
        this.vin = reservation.getVin();
        this.paymentMethodExpected = paymentMethodExpected;
        this.totalPrice = totalPrice;
        this.paidAmount = new BigDecimal("0.00");
        this.contractStatus = ContractStatus.DRAFT;
    }

    public UUID getId() { return id; }
    public String getContractNumber() { return contractNumber; }
    public UUID getQuotationId() { return quotationId; }
    public UUID getReservationId() { return reservationId; }
    public UUID getLeadId() { return leadId; }
    public UUID getCustomerId() { return customerId; }
    public UUID getSalesStaffId() { return salesStaffId; }
    public String getVin() { return vin; }
    public BigDecimal getTotalPrice() { return totalPrice; }
    public BigDecimal getPaidAmount() { return paidAmount; }
    public ContractPaymentMethod getPaymentMethodExpected() { return paymentMethodExpected; }
    public ContractStatus getContractStatus() { return contractStatus; }
    public ContractWorkflowStatus getWorkflowStatus() { return workflowStatus; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }
    public OffsetDateTime getSignedAt() { return signedAt; }
    public boolean isPdiPassedSnapshot() { return pdiPassedSnapshot; }
    public Map<String, String> getPrintSupplement() { return printSupplement; }
    public void setPrintSupplement(Map<String, String> value) { printSupplement = value; }

    public void markPdiPassed() { pdiPassedSnapshot = true; }

    public void confirmPaidAmount(BigDecimal amount) {
        paidAmount = amount;
        contractStatus = amount.compareTo(totalPrice) == 0 ? ContractStatus.FULLY_PAID : ContractStatus.DEPOSITED;
    }

    public void changePaymentMethodExpected(ContractPaymentMethod value) { this.paymentMethodExpected = value; }
    public void setWorkflowStatus(ContractWorkflowStatus value) { this.workflowStatus = value; }

    public void cancel() { contractStatus = ContractStatus.CANCELLED; }

    public void sign(OffsetDateTime signedAt) {
        if (this.signedAt == null) {
            this.signedAt = signedAt;
        }
    }
}
