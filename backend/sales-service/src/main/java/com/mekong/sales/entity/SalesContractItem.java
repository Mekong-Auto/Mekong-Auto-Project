package com.mekong.sales.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Objects;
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

    @Column(name="item_name", nullable=false, length=200)
    private String itemName;

    @Column(name="quantity", nullable=false)
    private int quantity;

    @Column(name="unit_price", nullable=false, precision=15, scale=2)
    private BigDecimal unitPrice;

    @Column(name="line_total", nullable=false, precision=15, scale=2)
    private BigDecimal lineTotal;
    @Column(name = "promotion_id")
    private UUID promotionId;
    @Column(name = "discount_amount", nullable = false, precision = 15, scale = 2)
    private BigDecimal discountAmount = new BigDecimal("0.00");

    protected SalesContractItem() { }

    private SalesContractItem(
            UUID contractId,
            ContractItemType itemType,
            String itemName,
            int quantity,
            BigDecimal unitPrice,
            BigDecimal discountAmount,
            BigDecimal lineTotal,
            UUID promotionId) {
        this.contractId = Objects.requireNonNull(contractId, "contractId");
        this.itemType = Objects.requireNonNull(itemType, "itemType");
        String normalizedName = Objects.requireNonNull(itemName, "itemName").strip();
        if (normalizedName.isEmpty() || normalizedName.length() > 200) {
            throw new IllegalArgumentException("itemName must be 1..200 characters");
        }
        if (quantity < 1) {
            throw new IllegalArgumentException("quantity must be >= 1");
        }
        this.itemName = normalizedName;
        this.quantity = quantity;
        this.unitPrice = requireScale2NonNegative(unitPrice, "unitPrice");
        this.discountAmount = requireScale2NonNegative(discountAmount, "discountAmount");
        this.lineTotal = requireScale2NonNegative(lineTotal, "lineTotal");
        this.promotionId = promotionId;
    }

    public static SalesContractItem snapshot(
            UUID contractId,
            ContractItemType itemType,
            String itemName,
            int quantity,
            BigDecimal unitPrice,
            BigDecimal discountAmount,
            BigDecimal lineTotal) {
        return new SalesContractItem(contractId, itemType, itemName, quantity, unitPrice, discountAmount, lineTotal, null);
    }

    public static SalesContractItem snapshot(
            UUID contractId,
            ContractItemType itemType,
            String itemName,
            int quantity,
            BigDecimal unitPrice,
            BigDecimal discountAmount,
            BigDecimal lineTotal,
            UUID promotionId) {
        return new SalesContractItem(contractId, itemType, itemName, quantity, unitPrice, discountAmount, lineTotal, promotionId);
    }

    private static BigDecimal requireScale2NonNegative(BigDecimal value, String field) {
        BigDecimal scaled = Objects.requireNonNull(value, field).setScale(2, RoundingMode.UNNECESSARY);
        if (scaled.signum() < 0) {
            throw new IllegalArgumentException(field + " must be >= 0");
        }
        return scaled;
    }

    public UUID getId() { return id; }
    public UUID getContractId() { return contractId; }
    public ContractItemType getItemType() { return itemType; }
    public String getItemName() { return itemName; }
    public int getQuantity() { return quantity; }
    public BigDecimal getUnitPrice() { return unitPrice; }
    public UUID getPromotionId() { return promotionId; }
    public BigDecimal getDiscountAmount() { return discountAmount; }
    public BigDecimal getLineTotal() { return lineTotal; }
}
