package com.mekong.sales;

import com.mekong.sales.entity.HandoverStatus;
import com.mekong.sales.repository.VehicleHandoverRepository;
import com.mekong.sales.repository.WorkshopDeliveryProjection;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import java.time.OffsetDateTime;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@DataJpaTest(properties = {
        "spring.jpa.hibernate.ddl-auto=none"
})
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@EnabledIfEnvironmentVariable(named = "SALES_PG17_TEST_URL", matches = ".+")
class VehicleHandoverRepositoryPostgresTest {

    private static final OffsetDateTime T1 = OffsetDateTime.parse("2099-01-01T10:00:00Z");
    private static final OffsetDateTime T2 = OffsetDateTime.parse("2099-01-02T10:00:00Z");
    private static final OffsetDateTime T3 = OffsetDateTime.parse("2099-01-03T10:00:00Z");

    private static final String VIN_1 = "MR2KUAAG2N0099001";
    private static final String VIN_2 = "MR2KUAAG2N0099002";
    private static final String VIN_3 = "MR2KUAAG2N0099003";
    private static final String VIN_DRAFT = "MR2KUAAG2N0099004";

    @DynamicPropertySource
    static void postgresProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> System.getenv("SALES_PG17_TEST_URL"));
        registry.add("spring.datasource.username",
                () -> System.getenv().getOrDefault("SALES_PG17_TEST_USER", "postgres"));
        registry.add("spring.datasource.password",
                () -> System.getenv().getOrDefault("SALES_PG17_TEST_PASS", "postgres"));
    }

    @Autowired
    private VehicleHandoverRepository repository;

    @Autowired
    private JdbcTemplate jdbc;

    private long existingCompletedCount;
    private UUID handover1Id;
    private UUID handover2Id;
    private UUID handover3Id;

    @BeforeEach
    void setUp() {
        Long count = jdbc.queryForObject(
                "SELECT COUNT(*) FROM public.vehicle_handovers WHERE status = 'COMPLETED'", Long.class);
        existingCompletedCount = count != null ? count : 0L;

        handover1Id = insertVerifiedHandover(1, VIN_1, "COMPLETED", T1);
        handover2Id = insertVerifiedHandover(2, VIN_2, "COMPLETED", T2);
        handover3Id = insertVerifiedHandover(3, VIN_3, "COMPLETED", T3);
        insertVerifiedHandover(4, VIN_DRAFT, "DRAFT", T2);
    }

    private UUID insertVerifiedHandover(int idx, String vin, String status, OffsetDateTime updatedAt) {
        UUID staffId = UUID.fromString("11111111-1111-4111-8111-111111111104");
        UUID customerId = UUID.randomUUID();
        UUID leadId = UUID.randomUUID();
        UUID contractId = UUID.randomUUID();
        UUID handoverId = UUID.randomUUID();
        UUID docId = UUID.randomUUID();
        String suffix = String.format("%04d", 9900 + idx);

        jdbc.update("""
                INSERT INTO public.customers (customer_id, user_id, sales_staff_id, full_name, phone)
                VALUES (?, ?, ?, ?, ?)
                """, customerId, UUID.randomUUID(), staffId, "Test Customer " + idx, "090000" + suffix);

        jdbc.update("""
                INSERT INTO public.leads (
                    lead_id, customer_id, assigned_sales_staff_id, lead_code,
                    source, interested_model_id, lead_status
                )
                VALUES (?, ?, ?, ?, 'SHOWROOM', 1, 'WON')
                """, leadId, customerId, staffId, "LD-PG17-" + suffix);

        jdbc.update("""
                INSERT INTO public.sales_contracts (
                    contract_id, contract_number, lead_id, customer_id, sales_staff_id, vin,
                    total_price, paid_amount, contract_status, workflow_status,
                    signed_at, pdi_passed_snapshot
                )
                VALUES (?, ?, ?, ?, ?, ?, 500000000.00, 500000000.00, 'FULLY_PAID', 'VERIFIED', ?, true)
                """, contractId, "HD-PG17-" + suffix, leadId, customerId, staffId, vin, updatedAt);

        jdbc.update("""
                INSERT INTO public.sales_contract_signed_documents (
                    document_id, contract_id, storage_key, content_type, size_bytes,
                    document_status, uploaded_by, uploaded_at, verified_by, verified_at
                )
                VALUES (?, ?, ?, 'application/pdf', 1024, 'VERIFIED', ?, ?, ?, ?)
                """, docId, contractId, "sales/contracts/" + contractId + "/signed.pdf",
                staffId, updatedAt, staffId, updatedAt);

        jdbc.update("""
                INSERT INTO public.vehicle_handovers (
                    handover_id, contract_id, vin, sales_staff_id, handover_date,
                    odometer_reading, checklist_result, customer_signature_url, status, updated_at
                )
                VALUES (?, ?, ?, ?, ?, 15, '{}'::jsonb, 'https://example.com/sig.png', ?, ?)
                """, handoverId, contractId, vin, staffId, updatedAt, status, updatedAt);

        return handoverId;
    }

    @Test
    void emptyFiltersReturnAllCompletedAndSupportMultiPageCountQuery() {
        Sort sortDesc = Sort.by(Sort.Order.desc("updatedAt"), Sort.Order.asc("id"));
        long expectedTotal = existingCompletedCount + 3;
        int expectedPages = (int) Math.ceil(expectedTotal / 2.0);

        Page<WorkshopDeliveryProjection> page0 = repository.findCompletedWorkshopDeliveries(
                null, null, null, PageRequest.of(0, 2, sortDesc));
        assertThat(page0.getTotalElements()).isEqualTo(expectedTotal);
        assertThat(page0.getTotalPages()).isEqualTo(expectedPages);
        assertThat(page0.getContent())
                .extracting(WorkshopDeliveryProjection::handoverId)
                .containsExactly(handover3Id, handover2Id);
        assertThat(page0.getContent())
                .extracting(WorkshopDeliveryProjection::handoverStatus)
                .containsOnly(HandoverStatus.COMPLETED);

        Page<WorkshopDeliveryProjection> page1 = repository.findCompletedWorkshopDeliveries(
                null, null, null, PageRequest.of(1, 2, sortDesc));
        assertThat(page1.getTotalElements()).isEqualTo(expectedTotal);
        assertThat(page1.getTotalPages()).isEqualTo(expectedPages);
        assertThat(page1.getContent().get(0).handoverId()).isEqualTo(handover1Id);
    }

    @Test
    void vinOnlyFilterReturnsMatchingCompletedDelivery() {
        Page<WorkshopDeliveryProjection> page = repository.findCompletedWorkshopDeliveries(
                VIN_2, null, null, PageRequest.of(0, 10));
        assertThat(page.getTotalElements()).isEqualTo(1);
        assertThat(page.getContent())
                .extracting(WorkshopDeliveryProjection::handoverId)
                .containsExactly(handover2Id);

        Page<WorkshopDeliveryProjection> draftOnly = repository.findCompletedWorkshopDeliveries(
                VIN_DRAFT, null, null, PageRequest.of(0, 10));
        assertThat(draftOnly.getTotalElements()).isZero();
        assertThat(draftOnly.getContent()).isEmpty();
    }

    @Test
    void singleTimestampFiltersRespectInclusiveFromAndExclusiveTo() {
        Sort sortAsc = Sort.by(Sort.Order.asc("updatedAt"), Sort.Order.asc("id"));

        Page<WorkshopDeliveryProjection> fromOnly = repository.findCompletedWorkshopDeliveries(
                null, T2, null, PageRequest.of(0, 10, sortAsc));
        assertThat(fromOnly.getTotalElements()).isEqualTo(2);
        assertThat(fromOnly.getContent())
                .extracting(WorkshopDeliveryProjection::handoverId)
                .containsExactly(handover2Id, handover3Id);

        Sort sortDesc = Sort.by(Sort.Order.desc("updatedAt"), Sort.Order.asc("id"));
        Page<WorkshopDeliveryProjection> toOnly = repository.findCompletedWorkshopDeliveries(
                null, null, T2, PageRequest.of(0, 10, sortDesc));
        assertThat(toOnly.getTotalElements()).isEqualTo(existingCompletedCount + 1);
        assertThat(toOnly.getContent().get(0).handoverId()).isEqualTo(handover1Id);
        assertThat(toOnly.getContent())
                .extracting(WorkshopDeliveryProjection::handoverId)
                .doesNotContain(handover2Id, handover3Id);
    }

    @Test
    void bothTimestampsFilterHalfOpenInterval() {
        Sort sortAsc = Sort.by(Sort.Order.asc("updatedAt"), Sort.Order.asc("id"));

        Page<WorkshopDeliveryProjection> page = repository.findCompletedWorkshopDeliveries(
                null, T1, T3, PageRequest.of(0, 10, sortAsc));
        assertThat(page.getTotalElements()).isEqualTo(2);
        assertThat(page.getContent())
                .extracting(WorkshopDeliveryProjection::handoverId)
                .containsExactly(handover1Id, handover2Id);
    }
}
