package com.mekong.workshop.dto;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.mekong.workshop.util.VietnamLocalDateTimeSerializer;

import java.time.LocalDateTime;
import java.util.UUID;

public record ReceptionPhotoDTO(UUID id, String photoUrl, String contentType,
                                @JsonSerialize(using = VietnamLocalDateTimeSerializer.class)
                                LocalDateTime createdAt) {
}
