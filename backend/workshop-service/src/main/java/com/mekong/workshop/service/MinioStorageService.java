package com.mekong.workshop.service;

import com.mekong.workshop.exception.BusinessException;
import io.minio.MinioClient;
import io.minio.BucketExistsArgs;
import io.minio.MakeBucketArgs;
import io.minio.PutObjectArgs;
import io.minio.RemoveObjectArgs;
import io.minio.SetBucketPolicyArgs;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

@Service
public class MinioStorageService {

    private static final Set<String> ALLOWED_TYPES = Set.of("image/jpeg", "image/png", "image/webp");
    public static final long MAX_IMAGE_SIZE_BYTES = 5L * 1024 * 1024;
    private static final byte[] PNG_SIGNATURE = {
            (byte) 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a
    };

    private final MinioClient minioClient;
    private final String bucket;
    private final String publicUrl;
    private volatile boolean bucketReady;

    public MinioStorageService(
            MinioClient minioClient,
            @Value("${workshop.storage.bucket:mekong-workshop}") String bucket,
            @Value("${workshop.storage.public-url:http://localhost:9000}") String publicUrl) {
        this.minioClient = minioClient;
        this.bucket = bucket;
        this.publicUrl = publicUrl.replaceAll("/+$", "");
    }

    public StoredPhoto upload(UUID jobCardId, MultipartFile file) {
        return upload("job-cards/" + jobCardId + "/intake/", file);
    }

    public StoredPhoto uploadReception(UUID receptionId, MultipartFile file) {
        return upload("receptions/" + receptionId + "/intake/", file);
    }

    private StoredPhoto upload(String objectPrefix, MultipartFile file) {
        String contentType = file.getContentType();
        if (contentType == null || !ALLOWED_TYPES.contains(contentType.toLowerCase(Locale.ROOT))) {
            throw new IllegalArgumentException("Only jpg, png, and webp images are supported");
        }
        if (file.isEmpty() || file.getSize() > MAX_IMAGE_SIZE_BYTES) {
            throw new IllegalArgumentException("Image must be non-empty and no larger than 5 MB");
        }
        byte[] content;
        try {
            content = file.getBytes();
        } catch (IOException exception) {
            throw new BusinessException(HttpStatus.SERVICE_UNAVAILABLE, "STORAGE_UNAVAILABLE",
                    "Không thể đọc tệp ảnh tải lên. Vui lòng thử lại.", exception);
        }
        if (content.length == 0 || content.length > MAX_IMAGE_SIZE_BYTES) {
            throw new IllegalArgumentException("Image must be non-empty and no larger than 5 MB");
        }
        String detectedType = detectImageType(content);
        if (!detectedType.equalsIgnoreCase(contentType)) {
            throw new IllegalArgumentException("Image content does not match its declared media type");
        }
        String extension = extension(detectedType);
        String objectKey = objectPrefix + UUID.randomUUID() + extension;
        try {
            ensureBucket();
            minioClient.putObject(PutObjectArgs.builder()
                    .bucket(bucket)
                    .object(objectKey)
                    .contentType(detectedType)
                    .stream(new ByteArrayInputStream(content), content.length, -1)
                    .build());
            return new StoredPhoto(objectKey, publicUrlForObject(objectKey), detectedType);
        } catch (Exception exception) {
            throw new BusinessException(HttpStatus.SERVICE_UNAVAILABLE, "STORAGE_UNAVAILABLE",
                    "Dịch vụ lưu trữ ảnh đang tạm gián đoạn. Vui lòng thử lại sau.", exception);
        }
    }

    public void delete(String objectKey) {
        try {
            minioClient.removeObject(RemoveObjectArgs.builder()
                    .bucket(bucket)
                    .object(objectKey)
                    .build());
        } catch (Exception exception) {
            throw new BusinessException(HttpStatus.SERVICE_UNAVAILABLE, "STORAGE_UNAVAILABLE",
                    "Dịch vụ lưu trữ ảnh đang tạm gián đoạn. Vui lòng thử lại sau.", exception);
        }
    }

    public String publicUrlForObject(String objectKey) {
        if (objectKey == null || objectKey.isBlank()) {
            throw new IllegalArgumentException("Object key is required");
        }
        String normalizedKey = objectKey.replaceAll("^/+", "");
        return publicUrl + "/" + bucket + "/" + normalizedKey;
    }

    private synchronized void ensureBucket() throws Exception {
        if (bucketReady) {
            return;
        }
        if (!minioClient.bucketExists(BucketExistsArgs.builder().bucket(bucket).build())) {
            minioClient.makeBucket(MakeBucketArgs.builder().bucket(bucket).build());
        }
        String policy = """
                {
                  "Version": "2012-10-17",
                  "Statement": [
                    {
                      "Effect": "Allow",
                      "Principal": "*",
                      "Action": ["s3:GetObject"],
                      "Resource": [
                        "arn:aws:s3:::%s/job-cards/*",
                        "arn:aws:s3:::%s/receptions/*"
                      ]
                    }
                  ]
                }
                """.formatted(bucket, bucket);
        minioClient.setBucketPolicy(SetBucketPolicyArgs.builder()
                .bucket(bucket)
                .config(policy)
                .build());
        bucketReady = true;
    }

    private String extension(String contentType) {
        return switch (contentType.toLowerCase(Locale.ROOT)) {
            case "image/jpeg" -> ".jpg";
            case "image/png" -> ".png";
            case "image/webp" -> ".webp";
            default -> throw new IllegalArgumentException("Unsupported image type");
        };
    }

    private String detectImageType(byte[] content) {
        if (startsWith(content, PNG_SIGNATURE)) {
            return "image/png";
        }
        if (content.length >= 3
                && (content[0] & 0xff) == 0xff
                && (content[1] & 0xff) == 0xd8
                && (content[2] & 0xff) == 0xff) {
            return "image/jpeg";
        }
        if (content.length >= 12
                && content[0] == 'R' && content[1] == 'I' && content[2] == 'F' && content[3] == 'F'
                && content[8] == 'W' && content[9] == 'E' && content[10] == 'B' && content[11] == 'P') {
            return "image/webp";
        }
        throw new IllegalArgumentException("Uploaded file is not a supported image");
    }

    private boolean startsWith(byte[] content, byte[] signature) {
        if (content.length < signature.length) {
            return false;
        }
        for (int index = 0; index < signature.length; index++) {
            if (content[index] != signature[index]) {
                return false;
            }
        }
        return true;
    }

    public record StoredPhoto(String objectKey, String photoUrl, String contentType) {
    }
}
