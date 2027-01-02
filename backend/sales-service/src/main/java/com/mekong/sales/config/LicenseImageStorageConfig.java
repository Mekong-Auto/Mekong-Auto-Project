package com.mekong.sales.config;

import com.mekong.sales.client.LicenseImageStorage;
import com.mekong.sales.client.ContractDocumentStorage;
import com.mekong.sales.client.HandoverDocumentStorage;
import com.mekong.sales.client.MinioContractDocumentStorage;
import com.mekong.sales.client.MinioLicenseImageStorage;
import io.minio.MinioClient;
import java.net.URI;
import java.time.Duration;
import java.util.Locale;
import okhttp3.OkHttpClient;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(LicenseImageStorageProperties.class)
public class LicenseImageStorageConfig {

    @Bean
    @ConditionalOnExpression("'${sales.features.license-image-storage-enabled:false}' == 'true' or '${sales.features.contract-document-storage-enabled:false}' == 'true'")
    MinioClient salesPrivateMinioClient(
            LicenseImageStorageProperties properties,
            @Value("${sales.features.license-image-storage-enabled:false}") boolean licenseStorageEnabled) {
        if (licenseStorageEnabled) {
            validateEnabledProperties(properties);
        } else {
            validatePrivateStorageProperties(properties);
        }
        return createMinioClient(properties);
    }

    @Bean
    @ConditionalOnProperty(prefix = "sales.features", name = "license-image-storage-enabled", havingValue = "true")
    LicenseImageStorage minioLicenseImageStorage(MinioClient salesPrivateMinioClient,
            LicenseImageStorageProperties properties) {
        return new MinioLicenseImageStorage(salesPrivateMinioClient, properties);
    }

    @Bean
    @ConditionalOnProperty(prefix = "sales.features", name = "contract-document-storage-enabled", havingValue = "true")
    ContractDocumentStorage minioContractDocumentStorage(
            MinioClient salesPrivateMinioClient,
            LicenseImageStorageProperties properties) {
        return new MinioContractDocumentStorage(salesPrivateMinioClient, properties);
    }

    @Bean
    @ConditionalOnProperty(prefix = "sales.features", name = "contract-document-storage-enabled", havingValue = "true")
    HandoverDocumentStorage minioHandoverDocumentStorage(
            MinioClient salesPrivateMinioClient, LicenseImageStorageProperties properties) {
        return MinioContractDocumentStorage.forHandovers(salesPrivateMinioClient, properties);
    }

    static void validateEnabledProperties(LicenseImageStorageProperties properties) {
        validatePrivateStorageProperties(properties);
        requireHttpsOrigin(properties.publicOrigin());
    }

    static void validatePrivateStorageProperties(LicenseImageStorageProperties properties) {
        requireHttpOrHttpsUri(properties.endpoint(), "sales.license-storage.endpoint");
        requireBucket(properties.bucket());
        requireNonBlank(properties.accessKey(), "sales.license-storage.access-key");
        requireNonBlank(properties.secretKey(), "sales.license-storage.secret-key");
    }

    private static MinioClient createMinioClient(LicenseImageStorageProperties properties) {
        OkHttpClient httpClient = new OkHttpClient.Builder()
                .connectTimeout(Duration.ofMillis(properties.connectTimeoutMs()))
                .readTimeout(Duration.ofMillis(properties.readTimeoutMs()))
                .writeTimeout(Duration.ofMillis(properties.readTimeoutMs()))
                .callTimeout(Duration.ofMillis(properties.connectTimeoutMs() + properties.readTimeoutMs()))
                .retryOnConnectionFailure(false)
                .build();
        return MinioClient.builder()
                .endpoint(properties.endpoint().trim())
                .credentials(properties.accessKey().trim(), properties.secretKey().trim())
                .httpClient(httpClient)
                .build();
    }

    private static void requireNonBlank(String value, String propertyName) {
        if (value == null || value.isBlank()) {
            throw new IllegalStateException(propertyName + " must be configured when license image storage is enabled");
        }
    }

    private static void requireBucket(String bucket) {
        requireNonBlank(bucket, "sales.license-storage.bucket");
        String trimmed = bucket.trim();
        if (trimmed.contains("/") || trimmed.contains("\\") || trimmed.contains("..")) {
            throw new IllegalStateException("sales.license-storage.bucket must be a valid bucket name");
        }
    }

    private static void requireHttpOrHttpsUri(String value, String propertyName) {
        requireNonBlank(value, propertyName);
        URI uri;
        try {
            uri = URI.create(value.trim());
        } catch (IllegalArgumentException exception) {
            throw new IllegalStateException(propertyName + " must be a valid http or https URI");
        }
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
        if ((!"http".equals(scheme) && !"https".equals(scheme)) || uri.getHost() == null || uri.getRawUserInfo() != null) {
            throw new IllegalStateException(propertyName + " must be a valid http or https URI without userinfo");
        }
    }

    private static void requireHttpsOrigin(String value) {
        requireNonBlank(value, "sales.license-storage.public-origin");
        URI uri;
        try {
            uri = URI.create(value.trim());
        } catch (IllegalArgumentException exception) {
            throw new IllegalStateException("sales.license-storage.public-origin must be a valid https origin");
        }
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
        if (!"https".equals(scheme) || uri.getHost() == null || uri.getRawUserInfo() != null
                || (uri.getRawPath() != null && !uri.getRawPath().isEmpty() && !"/".equals(uri.getRawPath()))
                || uri.getRawQuery() != null || uri.getRawFragment() != null) {
            throw new IllegalStateException("sales.license-storage.public-origin must be a trusted https origin");
        }
    }
}
