package com.mekong.workshop;

import com.mekong.workshop.dto.InspectionReportDTO;
import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.repository.InspectionPackageRepository;
import com.mekong.workshop.repository.InspectionReportItemRepository;
import com.mekong.workshop.repository.InspectionReportRepository;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.service.InspectionReportService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.NONE,
        properties = "spring.jpa.hibernate.ddl-auto=validate")
@EnabledIfEnvironmentVariable(
        named = "WORKSHOP_INSPECTION_TEST_URL",
        matches = "jdbc:postgresql://.+")
class InspectionReportCreationPostgresTest {

    @Autowired
    private InspectionReportService inspectionReportService;

    @Autowired
    private JobCardRepository jobCardRepository;

    @Autowired
    private InspectionPackageRepository inspectionPackageRepository;

    @Autowired
    private InspectionReportRepository inspectionReportRepository;

    @Autowired
    private InspectionReportItemRepository inspectionReportItemRepository;

    @Autowired
    private PlatformTransactionManager transactionManager;

    private UUID jobCardId;

    @DynamicPropertySource
    static void postgresProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> System.getenv("WORKSHOP_INSPECTION_TEST_URL"));
        addEnvironmentProperty(registry, "spring.datasource.username", "WORKSHOP_INSPECTION_TEST_USERNAME");
        addEnvironmentProperty(registry, "spring.datasource.password", "WORKSHOP_INSPECTION_TEST_PASSWORD");
    }

    @Test
    void concurrentGetsCreateOneReportAndPersistGeneratedItemIds() throws Exception {
        String packageCode = inspectionPackageRepository.findByCodeIgnoreCaseAndActiveTrue("GENERAL")
                .orElseThrow(() -> new IllegalStateException("GENERAL inspection package is required for this test"))
                .getCode();
        JobCard card = new JobCard();
        card.setJobCardNumber("IR-" + UUID.randomUUID().toString().replace("-", "").substring(0, 20));
        card.setVin(UUID.randomUUID().toString().replace("-", "").substring(0, 17).toUpperCase());
        card.setCustomerId(UUID.randomUUID());
        card.setServiceAdvisorId(UUID.randomUUID());
        card.setForemanId(UUID.randomUUID());
        card.setIntakeOdometer(0);
        card.setFuelLevel("FULL");
        card.setIntakeImages("[]");
        card.setInitialSymptoms("inspection report concurrent creation regression");
        card.setServiceType("GENERAL_REPAIR");
        card.setStatus("INTAKE");
        card.setInspectionPackageCode(packageCode);
        card.setInspectionSystemCodes("[\"ENGINE\"]");
        card.setCreatedAt(LocalDateTime.now());
        TransactionTemplate transactions = new TransactionTemplate(transactionManager);
        jobCardId = transactions.execute(status -> jobCardRepository.saveAndFlush(card).getId());
        assertNotNull(jobCardId);

        var authentication = new UsernamePasswordAuthenticationToken(
                "inspection-report-concurrency-test",
                "n/a",
                List.of(new SimpleGrantedAuthority("ROLE_MANAGER")));
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(2);
        try {
            Future<InspectionReportDTO> first = executor.submit(() -> getAfterBarrier(
                    ready, start, jobCardId, authentication));
            Future<InspectionReportDTO> second = executor.submit(() -> getAfterBarrier(
                    ready, start, jobCardId, authentication));

            assertTrue(ready.await(10, TimeUnit.SECONDS), "both requests should be ready");
            start.countDown();
            InspectionReportDTO firstResult = first.get(30, TimeUnit.SECONDS);
            InspectionReportDTO secondResult = second.get(30, TimeUnit.SECONDS);

            assertEquals(firstResult.id(), secondResult.id());
            var report = inspectionReportRepository.findFirstByJobCardIdOrderByCreatedAtDesc(jobCardId)
                    .orElseThrow();
            assertEquals(firstResult.id(), report.getId());
            var items = inspectionReportItemRepository
                    .findByInspectionReportIdOrderBySystemGroupCodeAscItemNameAsc(report.getId());
            assertFalse(items.isEmpty(), "the selected ENGINE group should create report items");
            assertTrue(items.stream().allMatch(item -> item.getId() != null));
        } finally {
            start.countDown();
            executor.shutdownNow();
            assertTrue(executor.awaitTermination(10, TimeUnit.SECONDS));
        }
    }

    @AfterEach
    void removeFixture() {
        if (jobCardId == null) {
            return;
        }
        new TransactionTemplate(transactionManager).executeWithoutResult(status -> {
            inspectionReportRepository.findFirstByJobCardIdOrderByCreatedAtDesc(jobCardId).ifPresent(report -> {
                inspectionReportItemRepository.deleteAll(
                        inspectionReportItemRepository.findByInspectionReportIdOrderBySystemGroupCodeAscItemNameAsc(
                                report.getId()));
                inspectionReportRepository.delete(report);
            });
            jobCardRepository.deleteById(jobCardId);
        });
    }

    private InspectionReportDTO getAfterBarrier(
            CountDownLatch ready,
            CountDownLatch start,
            UUID id,
            UsernamePasswordAuthenticationToken authentication) throws Exception {
        ready.countDown();
        if (!start.await(10, TimeUnit.SECONDS)) {
            throw new IllegalStateException("concurrent request start timed out");
        }
        return inspectionReportService.getOrCreate(id, authentication);
    }

    private static void addEnvironmentProperty(
            DynamicPropertyRegistry registry, String property, String environmentVariable) {
        String value = System.getenv(environmentVariable);
        if (value != null && !value.isBlank()) {
            registry.add(property, () -> value);
        }
    }
}
