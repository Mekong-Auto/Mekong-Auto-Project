package com.mekong.workshop.dto;

import java.util.List;
import java.util.UUID;

public record PartsReservationRequest(
        UUID quotationId,
        Integer quotationVersion,
        List<PartsReservationItemDTO> items,
        String notes) {
}
