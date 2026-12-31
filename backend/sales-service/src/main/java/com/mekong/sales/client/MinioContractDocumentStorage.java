package com.mekong.sales.client;

import com.mekong.sales.config.LicenseImageStorageProperties;
import io.minio.GetObjectArgs;
import io.minio.GetObjectResponse;
import io.minio.MinioClient;
import io.minio.PutObjectArgs;
import io.minio.RemoveObjectArgs;
import io.minio.StatObjectArgs;
import io.minio.StatObjectResponse;
import io.minio.errors.ErrorResponseException;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

public final class MinioContractDocumentStorage implements ContractDocumentStorage {
    public static final String KEY_PREFIX = "sales/contracts/";
    public static final long MAX_DOCUMENT_BYTES = 10L * 1024 * 1024;
    private static final Set<String> ALLOWED_TYPES = Set.of("application/pdf", "image/jpeg", "image/png");
    private static final Set<String> NOT_FOUND_CODES = Set.of("NoSuchKey", "NoSuchObject", "ResourceNotFound");

    private final MinioClient minioClient;
    private final String bucket;
    private final String keyPrefix;
    private final String ownerMetadataKey;

    public MinioContractDocumentStorage(MinioClient minioClient, LicenseImageStorageProperties properties) {
        this(minioClient, properties, KEY_PREFIX, "contract-id");
    }

    public static HandoverDocumentStorage forHandovers(MinioClient minioClient, LicenseImageStorageProperties properties) {
        return new HandoverDocumentStorage(
                new MinioContractDocumentStorage(minioClient, properties, HandoverDocumentStorage.KEY_PREFIX, "handover-id"));
    }

    private MinioContractDocumentStorage(MinioClient minioClient, LicenseImageStorageProperties properties,
            String keyPrefix, String ownerMetadataKey) {
        this.minioClient = Objects.requireNonNull(minioClient, "minioClient must not be null");
        Objects.requireNonNull(properties, "properties must not be null");
        if (properties.bucket() == null || properties.bucket().isBlank()) {
            throw new IllegalArgumentException("bucket must not be blank");
        }
        this.bucket = properties.bucket().trim();
        this.keyPrefix = keyPrefix;
        this.ownerMetadataKey = ownerMetadataKey;
    }

    @Override
    public void store(UUID contractId, UUID documentId, String contentType, byte[] content) {
        validateIds(contractId, documentId);
        String normalizedType = normalizeType(contentType);
        if (content == null || content.length == 0 || content.length > MAX_DOCUMENT_BYTES) {
            throw new IllegalArgumentException("Contract document size is invalid");
        }
        try (var input = new ByteArrayInputStream(content)) {
            minioClient.putObject(PutObjectArgs.builder()
                    .bucket(bucket)
                    .object(objectKey(keyPrefix, contractId, documentId))
                    .contentType(normalizedType)
                    .userMetadata(Map.of(
                            ownerMetadataKey, contractId.toString(),
                            "document-id", documentId.toString()))
                    .stream(input, content.length, -1)
                    .build());
        } catch (Exception exception) {
            throw unavailable("store", exception);
        }
    }

    @Override
    public StoredContent openRead(UUID contractId, UUID documentId) {
        validateIds(contractId, documentId);
        String key = objectKey(keyPrefix, contractId, documentId);
        StatObjectResponse stat;
        try {
            stat = minioClient.statObject(StatObjectArgs.builder().bucket(bucket).object(key).build());
        } catch (Exception exception) {
            throw translateReadFailure("stat", exception);
        }
        Metadata metadata = validateMetadata(contractId, documentId, stat);
        GetObjectResponse stream = null;
        try {
            stream = minioClient.getObject(GetObjectArgs.builder().bucket(bucket).object(key).build());
            return new MinioStoredContent(metadata, stream);
        } catch (Exception exception) {
            closeQuietly(stream);
            throw unavailable("read", exception);
        }
    }

    @Override
    public void delete(UUID contractId, UUID documentId) {
        validateIds(contractId, documentId);
        try {
            minioClient.removeObject(RemoveObjectArgs.builder()
                    .bucket(bucket)
                    .object(objectKey(keyPrefix, contractId, documentId))
                    .build());
        } catch (Exception exception) {
            throw unavailable("delete", exception);
        }
    }

    public static String objectKey(UUID contractId, UUID documentId) {
        return objectKey(KEY_PREFIX, contractId, documentId);
    }

    static String objectKey(String prefix, UUID ownerId, UUID documentId) {
        validateIds(ownerId, documentId);
        return prefix + ownerId + "/" + documentId;
    }

    private Metadata validateMetadata(UUID contractId, UUID documentId, StatObjectResponse stat) {
        if (stat == null || stat.size() <= 0 || stat.size() > MAX_DOCUMENT_BYTES) {
            throw new StorageUnavailableException("Contract document metadata is invalid", null);
        }
        String contentType;
        try {
            contentType = normalizeType(stat.contentType());
        } catch (IllegalArgumentException exception) {
            throw new StorageUnavailableException("Contract document content type metadata is invalid", exception);
        }
        Map<String, String> metadata = stat.userMetadata();
        if (metadata == null
                || !contractId.toString().equals(metadata.get(ownerMetadataKey))
                || !documentId.toString().equals(metadata.get("document-id"))) {
            throw new StorageUnavailableException("Contract document ownership metadata is invalid", null);
        }
        return new Metadata(contentType, stat.size());
    }

    private static String normalizeType(String contentType) {
        if (contentType == null || !ALLOWED_TYPES.contains(contentType.trim().toLowerCase(Locale.ROOT))) {
            throw new IllegalArgumentException("Unsupported contract document content type");
        }
        return contentType.trim().toLowerCase(Locale.ROOT);
    }

    private static void validateIds(UUID contractId, UUID documentId) {
        if (contractId == null || documentId == null) {
            throw new IllegalArgumentException("contractId and documentId must not be null");
        }
    }

    private static RuntimeException translateReadFailure(String operation, Exception exception) {
        if (exception instanceof ErrorResponseException error) {
            String code = error.errorResponse() == null ? null : error.errorResponse().code();
            int status = error.response() == null ? 0 : error.response().code();
            if (status == 404 || (code != null && NOT_FOUND_CODES.contains(code))) {
                return new DocumentNotFoundException("Contract document not found");
            }
        }
        return unavailable(operation, exception);
    }

    private static StorageUnavailableException unavailable(String operation, Exception exception) {
        return new StorageUnavailableException("Contract document storage " + operation + " failed", exception);
    }

    private static void closeQuietly(InputStream stream) {
        if (stream == null) return;
        try {
            stream.close();
        } catch (IOException ignored) {
            // Preserve the storage error that caused cleanup.
        }
    }

    private static final class MinioStoredContent implements StoredContent {
        private final Metadata metadata;
        private final InputStream stream;
        private boolean closed;

        private MinioStoredContent(Metadata metadata, InputStream stream) {
            this.metadata = metadata;
            this.stream = Objects.requireNonNull(stream, "stream must not be null");
        }

        @Override
        public Metadata metadata() {
            return metadata;
        }

        @Override
        public InputStream stream() {
            return stream;
        }

        @Override
        public void close() {
            if (!closed) {
                closed = true;
                closeQuietly(stream);
            }
        }
    }
}
