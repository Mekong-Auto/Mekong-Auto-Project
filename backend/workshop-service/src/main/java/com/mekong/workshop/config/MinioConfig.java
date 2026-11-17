package com.mekong.workshop.config;

import io.minio.MinioClient;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class MinioConfig {

    @Bean
    MinioClient minioClient(
            @Value("${workshop.storage.endpoint:http://localhost:9000}") String endpoint,
            @Value("${workshop.storage.access-key:minioadmin}") String accessKey,
            @Value("${workshop.storage.secret-key:minioadmin}") String secretKey) {
        return MinioClient.builder()
                .endpoint(endpoint)
                .credentials(accessKey, secretKey)
                .build();
    }
}
