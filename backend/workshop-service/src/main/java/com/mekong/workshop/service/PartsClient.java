package com.mekong.workshop.service;

import com.mekong.workshop.dto.PartsReleaseRequest;
import com.mekong.workshop.dto.PartsReservationRequest;
import com.mekong.workshop.dto.PartsIssueRequest;
import com.mekong.workshop.dto.PartsBackorderRequest;
import com.mekong.workshop.dto.PartsBackorderResponse;
import com.mekong.workshop.dto.PartsCatalogItemDTO;

import java.util.List;
import java.util.UUID;

public interface PartsClient {

    void reserveParts(UUID jobCardId, PartsReservationRequest request);

    void releaseParts(UUID jobCardId, PartsReleaseRequest request);

    void issueParts(UUID jobCardId, PartsIssueRequest request);

    PartsBackorderResponse createBackorder(UUID jobCardId, PartsBackorderRequest request);

    List<PartsBackorderResponse> getBackorders(UUID jobCardId);

    PartsBackorderResponse getBackorder(UUID poId);

    PartsCatalogItemDTO getPartCatalogItem(String partNumber);
}
