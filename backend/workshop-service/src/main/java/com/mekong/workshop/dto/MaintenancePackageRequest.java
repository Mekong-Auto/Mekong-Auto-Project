package com.mekong.workshop.dto;

import java.math.BigDecimal;
import java.util.List;

public record MaintenancePackageRequest(String code, String name, Integer mileageMilestone,
                                        String description, BigDecimal estimatedCost,
                                        List<String> recommendedItems, Boolean active) {}
