package com.mekong.workshop.dto;

import lombok.Data;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

@Data
public class GenerateQuotationRequest {
    private List<QuotationPart> parts = new ArrayList<>();

    @DecimalMin(value = "0.0", message = "Thuế suất không được nhỏ hơn 0.")
    @DecimalMax(value = "1.0", message = "Thuế suất không được lớn hơn 1.")
    private BigDecimal taxRate = BigDecimal.valueOf(0.10);
}
