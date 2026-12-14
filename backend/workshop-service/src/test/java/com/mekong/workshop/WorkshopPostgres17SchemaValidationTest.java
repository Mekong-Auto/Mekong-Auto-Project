package com.mekong.workshop;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "spring.jpa.hibernate.ddl-auto=validate")
@EnabledIfEnvironmentVariable(
        named = "WORKSHOP_SCHEMA_VALIDATION_URL",
        matches = "jdbc:postgresql://.+")
class WorkshopPostgres17SchemaValidationTest {

    @Autowired
    private TestRestTemplate restTemplate;

    @LocalServerPort
    private int port;

    @DynamicPropertySource
    static void postgresProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> System.getenv("WORKSHOP_SCHEMA_VALIDATION_URL"));
        registry.add("spring.datasource.username", () -> System.getenv("WORKSHOP_SCHEMA_VALIDATION_USERNAME"));
        registry.add("spring.datasource.password", () -> System.getenv("WORKSHOP_SCHEMA_VALIDATION_PASSWORD"));
    }

    @Test
    void applicationBootsAndValidatesAllEntityMappingsAgainstPostgresSchema() {
        ResponseEntity<String> response = restTemplate.getForEntity(
                "http://localhost:" + port + "/", String.class);

        assertTrue(response.getStatusCode() == HttpStatus.OK
                        || response.getStatusCode() == HttpStatus.UNAUTHORIZED,
                "root health endpoint should be ready after Hibernate validation");
    }
}
