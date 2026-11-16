package com.mekong.workshop.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;
import java.util.UUID;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record PartsIssueRequest(UUID requestId, UUID quotationId, Integer quotationVersion,
                                List<PartsIssueItemDTO> items, String notes, UUID performedBy) {}
