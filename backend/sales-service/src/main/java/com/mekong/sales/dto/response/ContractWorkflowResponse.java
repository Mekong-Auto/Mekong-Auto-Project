package com.mekong.sales.dto.response;

import com.mekong.sales.entity.ContractWorkflowStatus;
import java.util.List;
import java.util.UUID;

public record ContractWorkflowResponse(
        UUID contractId,
        ContractWorkflowStatus status,
        List<ContractWorkflowEventResponse> events,
        ContractSignedDocumentResponse latestSignedDocument) {
}
