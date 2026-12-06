package com.mekong.workshop.dto;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.mekong.workshop.entity.ReceptionStatusHistory;
import com.mekong.workshop.util.VietnamLocalDateTimeSerializer;

import java.time.LocalDateTime;
import java.util.UUID;

public record ReceptionHistoryDTO(
        UUID id,
        String eventType,
        String previousStatus,
        String newStatus,
        String actorIdentifier,
        String actorRole,
        String reason,
        @JsonSerialize(using = VietnamLocalDateTimeSerializer.class) LocalDateTime changedAt) {

    public static ReceptionHistoryDTO from(ReceptionStatusHistory history) {
        return new ReceptionHistoryDTO(history.getId(), history.getEventType(),
                history.getPreviousStatus(), history.getNewStatus(), history.getActorIdentifier(),
                history.getActorRole(), history.getReason(), history.getChangedAt());
    }
}
