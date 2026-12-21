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
import com.mekong.workshop.repository.PreDeliveryAccessoryRequestRepository;
import com.mekong.workshop.repository.QcInspectionRepository;
import com.mekong.workshop.repository.RecallCampaignVinRepository;
import com.mekong.workshop.repository.ReceptionRepository;
import com.mekong.workshop.repository.ServiceQuotationRepository;
import com.mekong.workshop.repository.WarrantyClaimRepository;
import com.mekong.workshop.repository.WarrantyReturnedPartRepository;
import com.mekong.workshop.repository.WorkshopDeliverySyncRecordRepository;
import com.mekong.workshop.service.VehicleLifecycleService;
import com.mekong.workshop.service.WorkshopReportService;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.jpa.domain.Specification;

import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertNotNull;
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

    @Autowired
    private QcInspectionRepository qcInspectionRepository;

    @Autowired
    private PreDeliveryAccessoryRequestRepository preDeliveryAccessoryRequestRepository;

    @Autowired
    private RecallCampaignVinRepository recallCampaignVinRepository;

    @Autowired
    private WarrantyClaimRepository warrantyClaimRepository;

    @Autowired
    private WarrantyReturnedPartRepository warrantyReturnedPartRepository;

    @Autowired
    private WorkshopDeliverySyncRecordRepository workshopDeliverySyncRecordRepository;

    @Autowired
    private WorkshopReportService workshopReportService;

    @Autowired
    private VehicleLifecycleService vehicleLifecycleService;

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

    @Test
    void analyticsAndMonitoringQueriesExecuteCleanlyAgainstPostgres17() {
        LocalDateTime from = LocalDateTime.of(2026, 1, 1, 0, 0);
        LocalDateTime to = LocalDateTime.of(2027, 1, 1, 0, 0);

        assertNotNull(serviceQuotationRepository.sumCustomerSettledRevenue(from, to));
        assertNotNull(serviceQuotationRepository.findCurrentSentBefore(LocalDateTime.now().minusHours(24)));
        assertNotNull(qcInspectionRepository.findByInspectedAtGreaterThanEqualAndInspectedAtLessThan(from, to));
        assertNotNull(jobCardRepository.findByStatusInAndEndTimeGreaterThanEqualAndEndTimeLessThan(
                List.of("COMPLETED", "CLOSED", "INSPECTION_COMPLETED"), from, to));
        assertNotNull(jobCardRepository.findByStatusNotIn(
                List.of("COMPLETED", "CLOSED", "CANCELLED", "INSPECTION_COMPLETED")));
        assertNotNull(preDeliveryAccessoryRequestRepository.findByVinOrderByCreatedAtDesc("RL4BZ3CDX00000001"));
        assertTrue(preDeliveryAccessoryRequestRepository.countByExecutionStatus("WAITING_PARTS") >= 0);
        assertNotNull(preDeliveryAccessoryRequestRepository.findByExecutionStatusNotIn(
                List.of("COMPLETED", "CANCELLED")));
        assertNotNull(workshopDeliverySyncRecordRepository.findByVinOrderByHandoverDateDesc("RL4BZ3CDX00000001"));
        assertNotNull(recallCampaignVinRepository.findByVin("RL4BZ3CDX00000001"));
        assertNotNull(warrantyClaimRepository.findInPeriod(from, to));
        assertNotNull(warrantyReturnedPartRepository.findByReturnStatusAndCreatedAtBeforeOrderByCreatedAtAsc(
                "PENDING_RETURN", OffsetDateTime.now().minusDays(3)));

        assertNotNull(workshopReportService.getKpiReport("2026-01-01", "2026-12-31"));
        assertNotNull(workshopReportService.getSlaAlerts());
        assertNotNull(vehicleLifecycleService.getLifecycle("RL4BZ3CDX00000001", null));
    }
}
