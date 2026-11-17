package com.mekong.workshop.dto;

import java.math.BigDecimal;
import java.util.Map;

public record DashboardSummaryDTO(long totalJobCards, Map<String, Long> jobCardsByStatus,
                                  Map<String, Long> baysByStatus, BigDecimal totalRevenue,
                                  double averageCsat, long csatCount) {}
