package com.mekong.workshop.service;

import io.minio.MinioClient;
import io.minio.BucketExistsArgs;
import io.minio.MakeBucketArgs;
import io.minio.PutObjectArgs;
import io.minio.SetBucketPolicyArgs;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.util.Locale;
import java.util.Set;
import java.util.UUID;

@Service
public class MinioStorageService {

    private static final Set<String> ALLOWED_TYPES = Set.of("image/jpeg", "image/png", "image/webp");

    private final MinioClient minioClient;
    private final String bucket;
    private final String publicUrl;

    public MinioStorageService(
            MinioClient minioClient,
            @Value("${workshop.storage.bucket:mekong-workshop}") String bucket,
            @Value("${workshop.storage.public-url:http://localhost:9000}") String publicUrl) {
        this.minioClient = minioClient;
        this.bucket = bucket;
        this.publicUrl = publicUrl.replaceAll("/$", "");
    }

    public StoredPhoto upload(UUID jobCardId, MultipartFile file) {
        String contentType = file.getContentType();
        if (contentType == null || !ALLOWED_TYPES.contains(contentType.toLowerCase(Locale.ROOT))) {
            throw new IllegalArgumentException("Only jpg, png and webp images are supported");
        }
        String extension = extension(contentType);
        String objectKey = "job-cards/" + jobCardId + "/intake/" + UUID.randomUUID() + extension;
        try {
            ensureBucket();
            minioClient.putObject(PutObjectArgs.builder()
                    .bucket(bucket)
                    .object(objectKey)
                    .contentType(contentType)
                    .stream(file.getInputStream(), file.getSize(), -1)
                    .build());
            return new StoredPhoto(objectKey, publicUrl + "/" + bucket + "/" + objectKey, contentType);
        } catch (Exception exception) {
            throw new IllegalStateException("Could not upload intake photo to storage", exception);
        }
    }

    private void ensureBucket() throws Exception {
        if (minioClient.bucketExists(BucketExistsArgs.builder().bucket(bucket).build())) {
            return;
        }
        minioClient.makeBucket(MakeBucketArgs.builder().bucket(bucket).build());
        String policy = """
                {
                  "Version": "2012-10-17",
                  "Statement": [
                    {
                      "Effect": "Allow",
                      "Principal": "*",
                      "Action": ["s3:GetObject"],
                      "Resource": ["arn:aws:s3:::%s/job-cards/*"]
                    }
                  ]
                }
                """.formatted(bucket);
        minioClient.setBucketPolicy(SetBucketPolicyArgs.builder()
                .bucket(bucket)
                .config(policy)
                .build());
    }

    private String extension(String contentType) {
        return switch (contentType.toLowerCase(Locale.ROOT)) {
            case "image/jpeg" -> ".jpg";
            case "image/png" -> ".png";
            case "image/webp" -> ".webp";
            default -> throw new IllegalArgumentException("Unsupported image type");
        };
    }

    public record StoredPhoto(String objectKey, String photoUrl, String contentType) {
    }
}
