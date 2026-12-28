package com.mekong.sales.client;

import java.io.InputStream;
import java.util.UUID;

public interface ContractDocumentStorage {
    void store(UUID contractId, UUID documentId, String contentType, byte[] content);

    StoredContent openRead(UUID contractId, UUID documentId);

    void delete(UUID contractId, UUID documentId);

    record Metadata(String contentType, long sizeBytes) { }

    interface StoredContent extends AutoCloseable {
        Metadata metadata();

        InputStream stream();

        @Override
        void close();
    }

    final class DocumentNotFoundException extends RuntimeException {
        public DocumentNotFoundException(String message) {
            super(message);
        }
    }

    final class StorageUnavailableException extends RuntimeException {
        public StorageUnavailableException(String message, Throwable cause) {
            super(message, cause);
        }
    }
}
