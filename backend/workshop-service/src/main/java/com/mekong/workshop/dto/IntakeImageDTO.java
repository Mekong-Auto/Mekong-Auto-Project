package com.mekong.workshop.dto;

import java.time.OffsetDateTime;
import java.util.UUID;

public record IntakeImageDTO(UUID id, String url, OffsetDateTime takenAt) {
}
