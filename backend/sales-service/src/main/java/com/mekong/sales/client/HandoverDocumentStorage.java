package com.mekong.sales.client;

import java.util.UUID;

public record HandoverDocumentStorage(ContractDocumentStorage documents) {
    public static final String KEY_PREFIX = "sales/handovers/";

    public static String objectKey(UUID handoverId, UUID documentId) {
        return MinioContractDocumentStorage.objectKey(KEY_PREFIX, handoverId, documentId);
    }
}
