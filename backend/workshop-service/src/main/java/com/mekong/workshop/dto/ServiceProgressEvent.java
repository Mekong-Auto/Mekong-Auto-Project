package com.mekong.workshop.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record ServiceProgressEvent(
        String eventType,
        TaskProgressPayload task,
        String dispatchedBy,
        String timestamp,
        String jobCardStatus) {
}
