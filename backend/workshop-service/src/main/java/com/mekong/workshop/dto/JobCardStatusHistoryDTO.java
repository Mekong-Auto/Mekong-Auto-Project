package com.mekong.workshop.dto;

import java.time.LocalDateTime;
import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.mekong.workshop.util.VietnamLocalDateTimeSerializer;

public record JobCardStatusHistoryDTO(
        String status,
        @JsonSerialize(using = VietnamLocalDateTimeSerializer.class) LocalDateTime changedAt,
        String changedBy) {
}
