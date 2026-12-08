package com.mekong.workshop.dto;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.mekong.workshop.entity.AppointmentHistory;
import com.mekong.workshop.util.VietnamLocalDateTimeSerializer;

import java.time.LocalDateTime;
import java.util.UUID;

public record AppointmentHistoryResponseDTO(
        UUID id,
        String eventType,
        String previousStatus,
        String newStatus,
        @JsonSerialize(using = VietnamLocalDateTimeSerializer.class) LocalDateTime previousScheduledTime,
        @JsonSerialize(using = VietnamLocalDateTimeSerializer.class) LocalDateTime newScheduledTime,
        String actorIdentifier,
        String actorRole,
        String reason,
        @JsonSerialize(using = VietnamLocalDateTimeSerializer.class) LocalDateTime changedAt,
        Integer earlyMinutes,
        Integer lateMinutes,
        String punctualityStatus) {

    public static AppointmentHistoryResponseDTO from(AppointmentHistory history) {
        return new AppointmentHistoryResponseDTO(
                history.getId(), history.getEventType(), history.getPreviousStatus(), history.getNewStatus(),
                history.getPreviousScheduledTime(), history.getNewScheduledTime(),
                history.getActorIdentifier(), history.getActorRole(), history.getReason(), history.getChangedAt(),
                history.getEarlyMinutes(), history.getLateMinutes(), history.getPunctualityStatus());
    }
}
