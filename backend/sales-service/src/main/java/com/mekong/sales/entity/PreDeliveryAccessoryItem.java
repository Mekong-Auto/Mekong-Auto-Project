package com.mekong.sales.entity;

import jakarta.persistence.*;
import java.util.UUID;
import org.springframework.data.domain.Persistable;

@Entity
@Table(name = "pre_delivery_accessory_items", schema = "public")
public class PreDeliveryAccessoryItem implements Persistable<UUID> {
    @Id
    @Column(name = "sales_item_id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "sales_request_id", nullable = false, updatable = false)
    private UUID salesRequestId;

    @Column(name = "request_version", nullable = false, updatable = false)
    private int requestVersion;

    @Column(name = "part_number", nullable = false, length = 64, updatable = false)
    private String partNumber;

    @Column(name = "item_name", length = 160, updatable = false)
    private String itemName;

    @Column(name = "quantity_requested", nullable = false, updatable = false)
    private int quantityRequested;

    @Column(name = "mandatory_before_handover", nullable = false, updatable = false)
    private boolean mandatoryBeforeHandover;

    @Transient
    private boolean newEntity = true;

    protected PreDeliveryAccessoryItem() {
    }

    public PreDeliveryAccessoryItem(
            UUID id,
            UUID salesRequestId,
            int requestVersion,
            String partNumber,
            String itemName,
            int quantityRequested,
            boolean mandatoryBeforeHandover) {
        this.id = id;
        this.salesRequestId = salesRequestId;
        this.requestVersion = requestVersion;
        this.partNumber = partNumber;
        this.itemName = itemName;
        this.quantityRequested = quantityRequested;
        this.mandatoryBeforeHandover = mandatoryBeforeHandover;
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
    public UUID getId() {
        return id;
    }

    public UUID getSalesRequestId() { return salesRequestId; }
    public int getRequestVersion() { return requestVersion; }
    public String getPartNumber() { return partNumber; }
    public String getItemName() { return itemName; }
    public int getQuantityRequested() { return quantityRequested; }
    public boolean isMandatoryBeforeHandover() { return mandatoryBeforeHandover; }
}
