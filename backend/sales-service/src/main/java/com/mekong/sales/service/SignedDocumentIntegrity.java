package com.mekong.sales.service;

import com.mekong.sales.client.ContractDocumentStorage.Metadata;
import com.mekong.sales.client.ContractDocumentStorage.StorageUnavailableException;
import com.mekong.sales.client.ContractDocumentStorage.StoredContent;
import com.mekong.sales.exception.ContractException;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;

final class SignedDocumentIntegrity {
    private SignedDocumentIntegrity() {}

    static String sha256(byte[] bytes) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
        } catch (NoSuchAlgorithmException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    // Read only the bounded upload once. Serve those exact bytes even if the object changes later.
    static CheckedContent check(StoredContent source, long size, String type, String expectedHash) {
        try (source) {
            Metadata metadata = source.metadata();
            if (size < 1 || size > ContractSignedDocumentValidationPolicy.MAX_FILE_BYTES || metadata.sizeBytes() != size || !type.equals(metadata.contentType())) {
                throw mismatch();
            }
            byte[] bytes = source.stream().readNBytes((int) size + 1);
            if (bytes.length != size) throw mismatch();
            String actual = sha256(bytes);
            if (expectedHash != null && !expectedHash.equals(actual)) throw mismatch();
            return new CheckedContent(metadata, bytes, actual);
        } catch (IOException e) {
            throw new StorageUnavailableException("Failed to read contract document", e);
        }
    }

    private static ContractException mismatch() {
        return new ContractException(422, "CONTRACT_SIGNED_DOCUMENT_MISMATCH");
    }

    record CheckedContent(Metadata metadata, byte[] bytes, String hash) implements StoredContent {
        public InputStream stream() { return new ByteArrayInputStream(bytes); }
        public void close() { }
    }
}
