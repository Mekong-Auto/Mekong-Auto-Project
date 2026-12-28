package com.mekong.sales;

import com.mekong.sales.dto.request.AnalyticsRangeRequest;
import com.mekong.sales.dto.request.StaffConversionRequest;
import com.mekong.sales.entity.AiClassification;
import com.mekong.sales.repository.ContractRepository;
import com.mekong.sales.repository.SalesAnalyticsRepository;
import com.mekong.sales.repository.SalesAnalyticsRepository.LeadClassificationRow;
import com.mekong.sales.repository.SalesAnalyticsRepository.LeadCohortTotals;
import com.mekong.sales.repository.SalesAnalyticsRepository.StaffConversionRow;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.security.CurrentActorProvider;
import com.mekong.sales.service.SalesAnalyticsService;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.AuthenticationCredentialsNotFoundException;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class SalesAnalyticsServiceTest {
    private static final UUID MANAGER_ID = UUID.fromString("11111111-1111-4111-8111-111111111103");
    private static final UUID STAFF_1 = UUID.fromString("11111111-1111-4111-8111-111111111104");
    private static final UUID STAFF_2 = UUID.fromString("11111111-1111-4111-8111-111111111105");

    private SalesAnalyticsRepository repository;
    private ContractRepository contractRepository;
    private CurrentActorProvider actorProvider;
    private SalesAnalyticsService service;

    @BeforeEach
    void setup() {
        repository = mock(SalesAnalyticsRepository.class);
        contractRepository = mock(ContractRepository.class);
        actorProvider = mock(CurrentActorProvider.class);
        service = new SalesAnalyticsService(repository, contractRepository, actorProvider);
        when(actorProvider.current()).thenReturn(new CurrentActor(MANAGER_ID, Set.of("SALES_MANAGER")));
    }

    @Test
    void staffConversionComputesRatesAndPagination() {
        var request = staffRequest("2026-10-01T00:00:00+07:00", "2026-11-01T00:00:00+07:00");
        when(repository.countStaffInCohort(any(), any())).thenReturn(2L);
        when(repository.findStaffConversion(any(), any(), eq("salesStaffId"), eq("asc"), eq(20), eq(0L)))
                .thenReturn(List.of(
                        new StaffConversionRow(STAFF_1, 3L, 1L, 1L),
                        new StaffConversionRow(STAFF_2, 8L, 1L, 0L)));

        var response = service.getStaffConversion(request);

        assertEquals(2, response.data().size());
        assertEquals(new BigDecimal("33.33"), response.data().get(0).conversionRate());
        assertEquals(new BigDecimal("12.50"), response.data().get(1).conversionRate());
        assertEquals(1, response.meta().page());
        assertEquals(20, response.meta().pageSize());
        assertEquals(2L, response.meta().total());
        assertEquals(1L, response.meta().totalPages());
    }

    @Test
    void staffConversionHandlesEmptyCohortAndPageBeyondLastWithoutQueryingData() {
        var emptyRequest = staffRequest("2026-10-01T00:00:00Z", "2026-10-02T00:00:00Z");
        when(repository.countStaffInCohort(any(), any())).thenReturn(0L);

        var emptyResponse = service.getStaffConversion(emptyRequest);
        assertTrue(emptyResponse.data().isEmpty());
        assertEquals(0L, emptyResponse.meta().total());
        assertEquals(0L, emptyResponse.meta().totalPages());

        var beyondRequest = staffRequest("2026-10-01T00:00:00Z", "2026-10-02T00:00:00Z");
        beyondRequest.setPage(100_000_000);
        beyondRequest.setPageSize(100);
        when(repository.countStaffInCohort(any(), any())).thenReturn(3L);

        var beyondResponse = service.getStaffConversion(beyondRequest);
        assertTrue(beyondResponse.data().isEmpty());
        assertEquals(3L, beyondResponse.meta().total());
        assertEquals(1L, beyondResponse.meta().totalPages());

        verify(repository, never()).findStaffConversion(any(), any(), any(), any(), anyInt(), anyLong());
    }

    @Test
    void staffConversionUsesLongOffsetForLargePage() {
        var request = staffRequest("2026-10-01T00:00:00Z", "2026-10-02T00:00:00Z");
        request.setPage(25_000_000);
        request.setPageSize(100);
        long expectedOffset = 2_499_999_900L;
        when(repository.countStaffInCohort(any(), any())).thenReturn(expectedOffset + 5);
        when(repository.findStaffConversion(any(), any(), eq("salesStaffId"), eq("asc"), eq(100), eq(expectedOffset)))
                .thenReturn(List.of());

        var response = service.getStaffConversion(request);
        assertEquals(expectedOffset + 5, response.meta().total());
        verify(repository).findStaffConversion(any(), any(), eq("salesStaffId"), eq("asc"), eq(100), eq(expectedOffset));
    }

    @Test
    void leadClassificationAlwaysReturnsHotWarmColdInOrderAndNormalizesUtc() {
        var request = rangeRequest("2026-10-01T07:00:00+07:00", "2026-11-01T07:00:00+07:00");
        when(repository.findLeadClassificationTotals(any(), any())).thenReturn(new LeadCohortTotals(3L, 0L, 2L, 1L));
        when(repository.findLeadClassification(any(), any())).thenReturn(List.of(
                new LeadClassificationRow(AiClassification.COLD, 0L, 0L, 0L),
                new LeadClassificationRow(AiClassification.HOT, 3L, 2L, 1L)));

        var response = service.getLeadClassification(request);

        assertEquals(OffsetDateTime.of(2026, 10, 1, 0, 0, 0, 0, ZoneOffset.UTC), response.from());
        assertEquals(OffsetDateTime.of(2026, 11, 1, 0, 0, 0, 0, ZoneOffset.UTC), response.to());
        assertEquals(3L, response.totalLeads());
        assertEquals(0L, response.unscoredLeads());
        assertEquals(2L, response.totalClosedLeads());
        assertEquals(1L, response.totalHandedOverLeads());
        assertEquals(new BigDecimal("66.67"), response.overallConversionRate());

        assertEquals(3, response.classifications().size());
        assertEquals(AiClassification.HOT, response.classifications().get(0).classification());
        assertEquals(new BigDecimal("66.67"), response.classifications().get(0).conversionRate());
        assertEquals(AiClassification.WARM, response.classifications().get(1).classification());
        assertEquals(0L, response.classifications().get(1).totalLeads());
        assertNull(response.classifications().get(1).conversionRate());
        assertEquals(AiClassification.COLD, response.classifications().get(2).classification());
        assertNull(response.classifications().get(2).conversionRate());
    }

    @Test
    void leadClassificationEmptyCohortReturnsNullRates() {
        var request = rangeRequest("2026-10-01T00:00:00Z", "2026-10-02T00:00:00Z");
        when(repository.findLeadClassificationTotals(any(), any())).thenReturn(new LeadCohortTotals(0L, 0L, 0L, 0L));
        when(repository.findLeadClassification(any(), any())).thenReturn(List.of());

        var response = service.getLeadClassification(request);
        assertEquals(0L, response.totalLeads());
        assertEquals(0L, response.unscoredLeads());
        assertNull(response.overallConversionRate());
        response.classifications().forEach(bucket -> {
            assertEquals(0L, bucket.totalLeads());
            assertNull(bucket.conversionRate());
        });
    }

    @Test
    void leadClassificationRejectsNullOrDuplicateBucketsInsteadOfMappingToCold() {
        var request = rangeRequest("2026-10-01T00:00:00Z", "2026-10-02T00:00:00Z");
        when(repository.findLeadClassification(any(), any()))
                .thenReturn(List.of(new LeadClassificationRow(null, 1L, 0L, 0L)));
        assertThrows(IllegalStateException.class, () -> service.getLeadClassification(request));

        when(repository.findLeadClassification(any(), any()))
                .thenReturn(List.of(
                        new LeadClassificationRow(AiClassification.HOT, 1L, 0L, 0L),
                        new LeadClassificationRow(AiClassification.HOT, 2L, 1L, 0L)));
        assertThrows(IllegalStateException.class, () -> service.getLeadClassification(request));
    }

    @ParameterizedTest
    @ValueSource(strings = {"CAR_SALES_STAFF", "FINANCE_CASHIER", "CUSTOMER", "SYSTEM_ADMIN"})
    void disallowedRolesFailBeforeQueryingRepository(String role) {
        when(actorProvider.current()).thenReturn(new CurrentActor(UUID.randomUUID(), Set.of(role)));
        assertThrows(AccessDeniedException.class,
                () -> service.getStaffConversion(staffRequest("2026-10-01T00:00:00Z", "2026-10-02T00:00:00Z")));
        assertThrows(AccessDeniedException.class,
                () -> service.getLeadClassification(rangeRequest("2026-10-01T00:00:00Z", "2026-10-02T00:00:00Z")));
        verifyNoInteractions(repository);
    }

    @Test
    void anonymousFailsBeforeQueryingRepository() {
        when(actorProvider.current()).thenThrow(new AuthenticationCredentialsNotFoundException("Authentication required"));
        assertThrows(AuthenticationCredentialsNotFoundException.class,
                () -> service.getStaffConversion(staffRequest("2026-10-01T00:00:00Z", "2026-10-02T00:00:00Z")));
        verifyNoInteractions(repository);
    }

    @Test
    void generalManagerCanReadAnalytics() {
        when(actorProvider.current()).thenReturn(new CurrentActor(UUID.randomUUID(), Set.of("GENERAL_MANAGER")));
        when(repository.findLeadClassificationTotals(any(), any())).thenReturn(new LeadCohortTotals(0L, 0L, 0L, 0L));
        when(repository.findLeadClassification(any(), any())).thenReturn(List.of());
        var response = service.getLeadClassification(rangeRequest("2026-10-01T00:00:00Z", "2026-10-02T00:00:00Z"));
        assertEquals(3, response.classifications().size());
    }

    @Test
    void repositoryExcludesNullStaffInStaffConversionAndFiltersScoredOnlyForBucketsWhileKeepingFullCohortTotals() {
        var em = mock(jakarta.persistence.EntityManager.class);
        var countQuery = mock(jakarta.persistence.Query.class);
        var listQuery = mock(jakarta.persistence.Query.class);
        var classQuery = mock(jakarta.persistence.Query.class);
        var totalsQuery = mock(jakarta.persistence.Query.class);
        var sqlCaptor = org.mockito.ArgumentCaptor.forClass(String.class);

        when(em.createNativeQuery(sqlCaptor.capture()))
                .thenReturn(countQuery, listQuery, classQuery, totalsQuery);
        when(countQuery.getSingleResult()).thenReturn(1L);
        UUID staffId = UUID.randomUUID();
        when(listQuery.getResultList()).thenReturn(List.<Object[]>of(new Object[]{staffId, 2L, 1L, 0L}));
        when(classQuery.getResultList()).thenReturn(List.<Object[]>of(new Object[]{"COLD", 1L, 0L, 0L}));
        when(totalsQuery.getSingleResult()).thenReturn(new Object[]{3L, 2L, 1L, 0L});

        var repo = new com.mekong.sales.repository.SalesAnalyticsRepository(em);
        var from = OffsetDateTime.parse("2026-10-01T00:00:00Z");
        var to = OffsetDateTime.parse("2026-10-02T00:00:00Z");

        assertEquals(1L, repo.countStaffInCohort(from, to));
        assertEquals(1, repo.findStaffConversion(from, to, "salesStaffId", "asc", 10, 0).size());
        assertEquals(1, repo.findLeadClassification(from, to).size());
        var totals = repo.findLeadClassificationTotals(from, to);
        assertEquals(new LeadCohortTotals(3L, 2L, 1L, 0L), totals);

        List<String> executedSql = sqlCaptor.getAllValues();
        assertTrue(executedSql.get(0).contains("l.assigned_sales_staff_id IS NOT NULL"));
        assertTrue(executedSql.get(1).contains("l.assigned_sales_staff_id IS NOT NULL"));
        assertFalse(executedSql.get(2).contains("assigned_sales_staff_id IS NOT NULL"));
        assertTrue(executedSql.get(2).contains("l.ai_scoring_status = 'SCORED'"));
        assertFalse(executedSql.get(3).contains("assigned_sales_staff_id IS NOT NULL"));
        assertTrue(executedSql.get(3).contains("l.ai_scoring_status <> 'SCORED'"));
    }

    @Test
    void staffConversionSkipsPageQueryWhenOnlyUnassignedLeadsExistWhileClassificationStillCountsThem() {
        var staffReq = staffRequest("2026-10-01T00:00:00Z", "2026-10-02T00:00:00Z");
        when(repository.countStaffInCohort(any(), any())).thenReturn(0L);

        var staffRes = service.getStaffConversion(staffReq);
        assertTrue(staffRes.data().isEmpty());
        assertEquals(0L, staffRes.meta().total());
        verify(repository, never()).findStaffConversion(any(), any(), any(), any(), anyInt(), anyLong());

        when(repository.findLeadClassificationTotals(any(), any())).thenReturn(new LeadCohortTotals(4L, 0L, 1L, 0L));
        when(repository.findLeadClassification(any(), any())).thenReturn(List.of(
                new LeadClassificationRow(AiClassification.WARM, 4L, 1L, 0L)));
        var classRes = service.getLeadClassification(rangeRequest("2026-10-01T00:00:00Z", "2026-10-02T00:00:00Z"));
        assertEquals(4L, classRes.totalLeads());
        assertEquals(0L, classRes.unscoredLeads());
        assertEquals(new BigDecimal("25.00"), classRes.overallConversionRate());
    }

    @Test
    void scoredColdZeroPointEntersColdBucketWhileFallbackColdZeroPointCountsOnlyAsUnscored() {
        // 1 scored COLD (score=0.00, aiScoringStatus=SCORED, not closed) + 1 fallback 0.00/COLD (aiScoringStatus=UNAVAILABLE, closed)
        when(repository.findLeadClassificationTotals(any(), any())).thenReturn(new LeadCohortTotals(2L, 1L, 1L, 0L));
        when(repository.findLeadClassification(any(), any())).thenReturn(List.of(
                new LeadClassificationRow(AiClassification.COLD, 1L, 0L, 0L)));

        var response = service.getLeadClassification(rangeRequest("2026-10-01T00:00:00Z", "2026-10-02T00:00:00Z"));

        assertEquals(2L, response.totalLeads());
        assertEquals(1L, response.unscoredLeads());
        assertEquals(1L, response.totalClosedLeads());
        assertEquals(0L, response.totalHandedOverLeads());
        assertEquals(new BigDecimal("50.00"), response.overallConversionRate());

        long bucketSum = response.classifications().stream().mapToLong(b -> b.totalLeads()).sum();
        assertEquals(1L, bucketSum);
        assertEquals(1L, response.classifications().get(2).totalLeads()); // COLD = 1 (scored 0.00 only)
        assertEquals(0L, response.classifications().get(2).closedLeads());
        assertEquals(new BigDecimal("0.00"), response.classifications().get(2).conversionRate());
    }

    @Test
    void cohortWithOnlyUnscoredLeadsKeepsAllThreeBucketsZeroWhileReportingCohortTotals() {
        when(repository.findLeadClassificationTotals(any(), any())).thenReturn(new LeadCohortTotals(3L, 3L, 1L, 1L));
        when(repository.findLeadClassification(any(), any())).thenReturn(List.of());

        var response = service.getLeadClassification(rangeRequest("2026-10-01T00:00:00Z", "2026-10-02T00:00:00Z"));

        assertEquals(3L, response.totalLeads());
        assertEquals(3L, response.unscoredLeads());
        assertEquals(1L, response.totalClosedLeads());
        assertEquals(1L, response.totalHandedOverLeads());
        assertEquals(new BigDecimal("33.33"), response.overallConversionRate());
        response.classifications().forEach(bucket -> {
            assertEquals(0L, bucket.totalLeads());
            assertEquals(0L, bucket.closedLeads());
            assertEquals(0L, bucket.handedOverLeads());
            assertNull(bucket.conversionRate());
        });
    }

    private static AnalyticsRangeRequest rangeRequest(String from, String to) {
        var request = new AnalyticsRangeRequest();
        request.setFrom(from);
        request.setTo(to);
        return request;
    }

    private static StaffConversionRequest staffRequest(String from, String to) {
        var request = new StaffConversionRequest();
        request.setFrom(from);
        request.setTo(to);
        return request;
    }
}
