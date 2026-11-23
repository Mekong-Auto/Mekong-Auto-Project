package com.mekong.sales.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.util.UUID;

@Entity
@Table(name = "sales_contract_items", schema = "public")
public class SalesContractItem {
    @Id @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name="item_id", nullable=false, updatable=false)
    private UUID id;

    @Column(name="contract_id", nullable=false, updatable=false)
    private UUID contractId;

    @Enumerated(EnumType.STRING)
    @Column(name="item_type", nullable=false, length=24)
    private ContractItemType itemType;

    @Transient
    private String itemCode;

    @Column(name="item_name", nullable=false, length=200)
    private String itemName;

    @Column(name="quantity", nullable=false)
    private int quantity;

    @Column(name="unit_price", nullable=false, precision=15, scale=2)
    private BigDecimal unitPrice;

    @Column(name="line_total", nullable=false, precision=15, scale=2)
    private BigDecimal totalAmount;
    @Column(name = "promotion_id")
    private UUID promotionId;
    @Column(name = "discount_amount", nullable = false, precision = 15, scale = 2)
    private BigDecimal discountAmount = new BigDecimal("0.00");

    protected SalesContractItem() { }

    public SalesContractItem(UUID contractId, BigDecimal insurance) {
        this.contractId = contractId;
        this.itemType = ContractItemType.INSURANCE;
        this.itemCode = "INS-EST";
        this.itemName = "Bảo hiểm (ước tính từ báo giá)";
        this.quantity = 1;
        this.unitPrice = insurance;
        this.totalAmount = insurance;
    }

    public UUID getId() { return id; }
    public UUID getContractId() { return contractId; }
    public ContractItemType getItemType() { return itemType; }
    public String getItemCode() { return itemCode; }
    public String getItemName() { return itemName; }
    public int getQuantity() { return quantity; }
    public BigDecimal getUnitPrice() { return unitPrice; }
    public BigDecimal getTotalAmount() { return totalAmount; }

}
