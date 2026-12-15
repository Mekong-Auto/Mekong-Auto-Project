package com.mekong.workshop.dto;

import jakarta.validation.constraints.Size;

import java.util.UUID;

public record JobCardFromReceptionRequest(
        UUID foremanId,
        @Size(max = 2000) String reason) {
}
