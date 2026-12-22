package com.mekong.sales.dto.response;

import com.mekong.sales.entity.ContractWorkflowAction;
import com.mekong.sales.entity.ContractWorkflowStatus;
import java.time.OffsetDateTime;
import java.util.UUID;

public record ContractWorkflowEventResponse(
        UUID id,
        ContractWorkflowAction action,
        ContractWorkflowStatus previousStatus,
        ContractWorkflowStatus nextStatus,
        UUID actorId,
        String note,
        OffsetDateTime createdAt) {
}
