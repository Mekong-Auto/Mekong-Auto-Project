package com.mekong.workshop.dto;

import lombok.Data;

import java.math.BigDecimal;

@Data
public class QuotationPart {
    private String partNumber;
    private String partName;
    private Integer quantity;
    private BigDecimal unitPrice;
}
