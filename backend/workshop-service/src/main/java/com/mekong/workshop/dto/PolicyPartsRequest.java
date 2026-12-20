package com.mekong.workshop.dto;

import java.util.List;

public record PolicyPartsRequest(
        List<PartsReservationItemDTO> items,
        String notes) {
}
