package com.mekong.sales.dto.response;

import com.mekong.sales.entity.ContractSignedDocumentStatus;
import java.time.OffsetDateTime;
import java.util.UUID;

public record ContractSignedDocumentResponse(
        UUID id,
        String contentType,
        long sizeBytes,
        ContractSignedDocumentStatus status,
        OffsetDateTime uploadedAt,
        OffsetDateTime verifiedAt,
        String verificationNote,
        String contentSha256) {
}
