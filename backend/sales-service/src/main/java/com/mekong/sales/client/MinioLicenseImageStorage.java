package com.mekong.sales.client;

import com.mekong.sales.config.LicenseImageStorageProperties;
import io.minio.GetObjectArgs;
import io.minio.GetObjectResponse;
import io.minio.MinioClient;
import io.minio.PutObjectArgs;
import io.minio.StatObjectArgs;
import io.minio.StatObjectResponse;
import io.minio.errors.ErrorResponseException;
import io.minio.errors.MinioException;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.security.InvalidKeyException;
import java.security.NoSuchAlgorithmException;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

public class MinioLicenseImageStorage implements LicenseImageStorage {

    public static final String KEY_PREFIX = "sales/license-images/";
    private static final Set<String> ALLOWED_CONTENT_TYPES = Set.of("image/jpeg", "image/png");
    private static final Set<String> NOT_FOUND_CODES = Set.of("NoSuchKey", "NoSuchObject", "ResourceNotFound");

    private final MinioClient minioClient;
    private final String bucket;
    private final long maxFileBytes;

    public MinioLicenseImageStorage(MinioClient minioClient, LicenseImageStorageProperties properties) {
        this.minioClient = Objects.requireNonNull(minioClient, "minioClient must not be null");
        Objects.requireNonNull(properties, "properties must not be null");
        if (properties.bucket() == null || properties.bucket().isBlank()) {
            throw new IllegalArgumentException("bucket must not be blank");
        }
        this.bucket = properties.bucket().trim();
        this.maxFileBytes = properties.maxFileBytes();
    }

    @Override
    public StoredImageMetadata store(UUID leadId, UUID imageId, String contentType, byte[] content) {
        validateIds(leadId, imageId);
        String normalizedType = normalizeContentType(contentType);
        if (content == null || content.length == 0) {
            throw new IllegalArgumentException("License image content must not be empty");
        }
        if (content.length > maxFileBytes) {
            throw new IllegalArgumentException("License image exceeds maximum allowed bytes");
        }

        String objectKey = objectKey(leadId, imageId);
        Map<String, String> metadata = Map.of(
                "lead-id", leadId.toString(),
                "image-id", imageId.toString());

        try (var input = new ByteArrayInputStream(content)) {
            minioClient.putObject(PutObjectArgs.builder()
                    .bucket(bucket)
                    .object(objectKey)
                    .contentType(normalizedType)
                    .userMetadata(metadata)
                    .stream(input, content.length, -1)
                    .build());
            return new StoredImageMetadata(leadId, imageId, normalizedType, content.length);
        } catch (Exception exception) {
            throw translateFailure("store", exception);
        }
    }

    @Override
    public StoredImageMetadata stat(UUID leadId, UUID imageId) {
        validateIds(leadId, imageId);
        String objectKey = objectKey(leadId, imageId);
        try {
            StatObjectResponse stat = minioClient.statObject(StatObjectArgs.builder()
                    .bucket(bucket)
                    .object(objectKey)
                    .build());
            return validateAndMapMetadata(leadId, imageId, stat);
        } catch (Exception exception) {
            throw translateFailure("stat", exception);
        }
    }

    @Override
    public StoredImageContent openRead(UUID leadId, UUID imageId) {
        StoredImageMetadata metadata = stat(leadId, imageId);
        String objectKey = objectKey(leadId, imageId);
        GetObjectResponse stream = null;
        try {
            stream = minioClient.getObject(GetObjectArgs.builder()
                    .bucket(bucket)
                    .object(objectKey)
                    .build());
            return new MinioStoredImageContent(metadata, stream);
        } catch (Exception exception) {
            closeQuietly(stream);
            throw translateFailure("openRead", exception);
        }
    }

    public static String objectKey(UUID leadId, UUID imageId) {
        validateIds(leadId, imageId);
        return KEY_PREFIX + leadId + "/" + imageId;
    }

    private StoredImageMetadata validateAndMapMetadata(UUID leadId, UUID imageId, StatObjectResponse stat) {
        if (stat == null) {
            throw new StorageUnavailableException("License image metadata missing from storage");
        }
        String normalizedType = normalizeStoredContentType(stat.contentType());
        long size = stat.size();
        if (size <= 0 || size > maxFileBytes) {
            throw new StorageUnavailableException("License image size metadata is invalid");
        }
        Map<String, String> userMetadata = stat.userMetadata();
        if (userMetadata == null || userMetadata.isEmpty()) {
            throw new StorageUnavailableException("License image ownership metadata is invalid");
        }
        UUID storedLeadId = parseMetadataUuid(userMetadata.get("lead-id"));
        UUID storedImageId = parseMetadataUuid(userMetadata.get("image-id"));
        if (!leadId.equals(storedLeadId) || !imageId.equals(storedImageId)) {
            throw new StorageUnavailableException("License image ownership metadata is invalid");
        }
        return new StoredImageMetadata(leadId, imageId, normalizedType, size);
    }

    private static UUID parseMetadataUuid(String rawValue) {
        if (rawValue == null || rawValue.isBlank()) {
            throw new StorageUnavailableException("License image ownership metadata is invalid");
        }
        try {
            return UUID.fromString(rawValue.trim());
        } catch (IllegalArgumentException exception) {
            throw new StorageUnavailableException("License image ownership metadata is invalid");
        }
    }

    private static void validateIds(UUID leadId, UUID imageId) {
        if (leadId == null || imageId == null) {
            throw new IllegalArgumentException("leadId and imageId must not be null");
        }
    }

    private static String normalizeContentType(String contentType) {
        if (contentType == null) {
            throw new IllegalArgumentException("Unsupported license image content type");
        }
        String normalized = contentType.trim().toLowerCase(Locale.ROOT);
        if (!ALLOWED_CONTENT_TYPES.contains(normalized)) {
            throw new IllegalArgumentException("Unsupported license image content type");
        }
        return normalized;
    }

    private static String normalizeStoredContentType(String contentType) {
        if (contentType == null) {
            throw new StorageUnavailableException("License image content type metadata is missing");
        }
        String normalized = contentType.trim().toLowerCase(Locale.ROOT);
        if (!ALLOWED_CONTENT_TYPES.contains(normalized)) {
            throw new StorageUnavailableException("License image content type metadata is unsupported");
        }
        return normalized;
    }

    private static RuntimeException translateFailure(String operation, Exception exception) {
        if (exception instanceof StorageNotFoundException notFound) {
            return notFound;
        }
        if (exception instanceof StorageUnavailableException unavailable) {
            return unavailable;
        }
        if (exception instanceof ErrorResponseException errorResponse) {
            String code = errorResponse.errorResponse() != null ? errorResponse.errorResponse().code() : null;
            int status = errorResponse.response() != null ? errorResponse.response().code() : 0;
            if (status == 404 || (code != null && NOT_FOUND_CODES.contains(code))) {
                return new StorageNotFoundException("License image not found in storage");
            }
            return new StorageUnavailableException("License image storage " + operation + " failed", errorResponse);
        }
        if (exception instanceof MinioException
                || exception instanceof IOException
                || exception instanceof InvalidKeyException
                || exception instanceof NoSuchAlgorithmException) {
            return new StorageUnavailableException("License image storage " + operation + " failed", exception);
        }
        return new StorageUnavailableException("License image storage " + operation + " failed unexpectedly", exception);
    }

    private static void closeQuietly(InputStream stream) {
        if (stream != null) {
            try {
                stream.close();
            } catch (IOException ignored) {
                // Ensure stream cleanup never masks the primary storage result or failure.
            }
        }
    }

    private static final class MinioStoredImageContent implements StoredImageContent {
        private final StoredImageMetadata metadata;
        private final InputStream stream;
        private volatile boolean closed;

        private MinioStoredImageContent(StoredImageMetadata metadata, InputStream stream) {
            this.metadata = metadata;
            this.stream = Objects.requireNonNull(stream, "stream must not be null");
        }

        @Override
        public StoredImageMetadata metadata() {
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
