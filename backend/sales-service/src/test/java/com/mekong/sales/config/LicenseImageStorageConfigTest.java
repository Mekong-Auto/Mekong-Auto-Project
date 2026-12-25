package com.mekong.sales.config;

import static org.assertj.core.api.Assertions.assertThat;

import com.mekong.sales.client.LicenseImageStorage;
import com.mekong.sales.client.ContractDocumentStorage;
import io.minio.MinioClient;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

class LicenseImageStorageConfigTest {

    private final ApplicationContextRunner contextRunner = new ApplicationContextRunner()
            .withUserConfiguration(LicenseImageStorageConfig.class);

    @Test
    void disabledStorageDoesNotRequireSecretsOrCreateMinioClient() {
        contextRunner
                .withPropertyValues("sales.features.license-image-storage-enabled=false")
                .run(context -> {
                    assertThat(context).hasNotFailed();
                    assertThat(context).doesNotHaveBean(MinioClient.class);
                    assertThat(context).doesNotHaveBean(LicenseImageStorage.class);
                    assertThat(context).hasSingleBean(LicenseImageStorageProperties.class);
                });
    }

    @Test
    void enabledStorageWithValidPropertiesCreatesClientAndAdapter() {
        contextRunner
                .withPropertyValues(
                        "sales.features.license-image-storage-enabled=true",
                        "sales.license-storage.endpoint=http://minio.internal:9000",
                        "sales.license-storage.bucket=mekong-sales-private",
                        "sales.license-storage.access-key=sales-key",
                        "sales.license-storage.secret-key=sales-secret",
                        "sales.license-storage.public-origin=https://sales.mekongauto.example")
                .run(context -> {
                    assertThat(context).hasNotFailed();
                    assertThat(context).hasSingleBean(MinioClient.class);
                    assertThat(context).hasSingleBean(LicenseImageStorage.class);
                });
    }

    @Test
    void contractDocumentsCanReusePrivateMinioWithoutRequiringPublicImageOrigin() {
        contextRunner
                .withPropertyValues(
                        "sales.features.license-image-storage-enabled=false",
                        "sales.features.contract-document-storage-enabled=true",
                        "sales.license-storage.endpoint=http://minio.internal:9000",
                        "sales.license-storage.bucket=mekong-sales-private",
                        "sales.license-storage.access-key=sales-key",
                        "sales.license-storage.secret-key=sales-secret")
                .run(context -> {
                    assertThat(context).hasNotFailed();
                    assertThat(context).hasSingleBean(MinioClient.class);
                    assertThat(context).doesNotHaveBean(LicenseImageStorage.class);
                    assertThat(context).hasSingleBean(ContractDocumentStorage.class);
                });
    }

    @Test
    void enabledStorageRejectsMissingSecretOrNonHttpsPublicOriginWithoutLeakingCredentials() {
        contextRunner
                .withPropertyValues(
                        "sales.features.license-image-storage-enabled=true",
                        "sales.license-storage.endpoint=http://minio.internal:9000",
                        "sales.license-storage.bucket=mekong-sales-private",
                        "sales.license-storage.access-key=super-secret-access",
                        "sales.license-storage.secret-key=super-secret-value",
                        "sales.license-storage.public-origin=http://sales.mekongauto.example")
                .run(context -> {
                    assertThat(context).hasFailed();
                    assertThat(context.getStartupFailure())
                            .hasRootCauseInstanceOf(IllegalStateException.class);
                    assertThat(context.getStartupFailure().toString())
                            .doesNotContain("super-secret-access")
                            .doesNotContain("super-secret-value");
                });
    }

    @Test
    void propertiesToStringRedactsCredentials() {
        LicenseImageStorageProperties properties = new LicenseImageStorageProperties(
                "http://minio.internal:9000",
                "mekong-sales-private",
                "my-access-key",
                "my-secret-key",
                "https://sales.mekongauto.example",
                0L,
                0,
                0,
                0L,
                0L,
                0L);

        String rendered = properties.toString();
        assertThat(rendered).doesNotContain("my-access-key").doesNotContain("my-secret-key");
        assertThat(rendered).contains("accessKey=[REDACTED]").contains("secretKey=[REDACTED]");
        assertThat(properties.maxFileBytes()).isEqualTo(LicenseImageStorageProperties.DEFAULT_MAX_FILE_BYTES);
        assertThat(properties.connectTimeoutMs()).isEqualTo(LicenseImageStorageProperties.DEFAULT_CONNECT_TIMEOUT_MS);
        assertThat(properties.readTimeoutMs()).isEqualTo(LicenseImageStorageProperties.DEFAULT_READ_TIMEOUT_MS);
    }
}
