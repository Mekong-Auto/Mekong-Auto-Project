package com.mekong.sales.client;

import java.io.InputStream;
import java.util.UUID;

public interface LicenseImageStorage {

    StoredImageMetadata store(UUID leadId, UUID imageId, String contentType, byte[] content);

    StoredImageMetadata stat(UUID leadId, UUID imageId);

    StoredImageContent openRead(UUID leadId, UUID imageId);

    record StoredImageMetadata(
            UUID leadId,
            UUID imageId,
            String contentType,
            long sizeBytes) { }

    interface StoredImageContent extends AutoCloseable {
        StoredImageMetadata metadata();

        InputStream stream();

        @Override
        void close();
    }

    final class StorageNotFoundException extends RuntimeException {
        public StorageNotFoundException(String message) {
            super(message);
        }
    }

    final class StorageUnavailableException extends RuntimeException {
        public StorageUnavailableException(String message) {
            super(message);
        }

        public StorageUnavailableException(String message, Throwable cause) {
            super(message, cause);
        }
    }
}
