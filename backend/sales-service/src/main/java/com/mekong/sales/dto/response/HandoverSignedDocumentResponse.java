package com.mekong.sales.dto.response;

import java.time.OffsetDateTime;
import java.util.UUID;

public record HandoverSignedDocumentResponse(UUID id, String contentType, long sizeBytes, OffsetDateTime uploadedAt) { }
