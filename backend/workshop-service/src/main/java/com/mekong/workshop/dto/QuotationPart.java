package com.mekong.workshop.dto;

import lombok.Data;

import java.math.BigDecimal;
import java.util.UUID;

@Data
public class QuotationPart {
    private String partNumber;
    private String partName;
    private Integer quantity;
    private BigDecimal unitPrice;
    private UUID taskId;
}
