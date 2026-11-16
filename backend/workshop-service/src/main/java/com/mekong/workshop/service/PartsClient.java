package com.mekong.workshop.service;

import com.mekong.workshop.dto.PartsReleaseRequest;
import com.mekong.workshop.dto.PartsReservationRequest;

import java.util.UUID;

public interface PartsClient {

    void reserveParts(UUID jobCardId, PartsReservationRequest request);

    void releaseParts(UUID jobCardId, PartsReleaseRequest request);
}
