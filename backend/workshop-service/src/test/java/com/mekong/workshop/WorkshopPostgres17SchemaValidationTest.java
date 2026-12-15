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
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.ReceptionRepository;
import com.mekong.workshop.repository.ServiceQuotationRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.jpa.domain.Specification;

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

    @Autowired
    private JobCardRepository jobCardRepository;

    @Autowired
    private JobTaskRepository jobTaskRepository;

    @Autowired
    private ReceptionRepository receptionRepository;

    @Autowired
    private ServiceQuotationRepository serviceQuotationRepository;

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

    @Test
    void listQueriesAcceptNullFiltersWithoutPostgresByteaUpperErrors() {
        assertTrue(jobCardRepository.findVisibleForList(
                        "ALL",
                        java.util.UUID.fromString("00000000-0000-0000-0000-000000000000"),
                        java.util.UUID.fromString("00000000-0000-0000-0000-000000000000"),
                        false, "", false, "", false,
                        java.time.LocalDateTime.of(1970, 1, 1, 0, 0), false,
                        java.time.LocalDateTime.of(2100, 1, 1, 0, 0),
                        false, java.time.LocalDateTime.now().minusDays(30),
                        java.util.List.of("DRAFT", "INTAKE", "IN_PROGRESS", "QC_PENDING"),
                        PageRequest.of(0, 20))
                .getContent() != null);

        assertTrue(jobTaskRepository.findTechnicianTasksForList(
                        java.util.UUID.fromString("00000000-0000-0000-0000-000000000000"),
                        java.util.UUID.fromString("00000000-0000-0000-0000-000000000000"),
                        false, false, false, "", false, java.time.LocalDateTime.of(1970, 1, 1, 0, 0),
                        false, java.time.LocalDateTime.of(2100, 1, 1, 0, 0), false,
                        java.time.LocalDateTime.now().minusDays(30),
                        java.util.List.of("DISPATCHED", "IN_PROGRESS", "PAUSED"),
                        java.util.List.of("DISPATCHED", "IN_PROGRESS", "PAUSED", "FINISHED"),
                        PageRequest.of(0, 20))
                .getContent() != null);

        assertTrue(receptionRepository.findAll(
                        Specification.where((root, query, cb) -> cb.and()),
                        PageRequest.of(0, 20))
                .getContent() != null);

        assertTrue(serviceQuotationRepository.findStaffSummaries(
                        false, "", false, java.util.UUID.fromString("00000000-0000-0000-0000-000000000000"), "%",
                        false, java.time.LocalDateTime.of(1970, 1, 1, 0, 0),
                        false, java.time.LocalDateTime.of(2100, 1, 1, 0, 0))
                != null);
    }
}
