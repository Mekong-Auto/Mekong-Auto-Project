package com.mekong.workshop.dto;

import lombok.Data;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

@Data
public class GenerateQuotationRequest {
    private List<QuotationPart> parts = new ArrayList<>();
    private BigDecimal taxRate = BigDecimal.valueOf(0.10);
}
