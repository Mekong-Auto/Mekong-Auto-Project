package com.mekong.workshop.service;

import com.mekong.workshop.dto.PartsBackorderRequest;
import com.mekong.workshop.dto.PartsBackorderResponse;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.UUID;

@Service
public class BackorderService {

    private final PartsClient partsClient;

    public BackorderService(PartsClient partsClient) {
        this.partsClient = partsClient;
    }

    public PartsBackorderResponse create(UUID jobCardId, PartsBackorderRequest request) {
        return partsClient.createBackorder(jobCardId, request);
    }

    public List<PartsBackorderResponse> getByJobCard(UUID jobCardId) {
        return partsClient.getBackorders(jobCardId);
    }
}
