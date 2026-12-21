package com.mekong.workshop.service;

import com.mekong.workshop.dto.WorkshopKpiReportDTO;
import com.mekong.workshop.dto.WorkshopSlaAlertsDTO;
import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.PreDeliveryAccessoryRequest;
import com.mekong.workshop.entity.QcInspection;
import com.mekong.workshop.entity.ServiceQuotation;
import com.mekong.workshop.entity.WarrantyClaim;
import com.mekong.workshop.entity.WarrantyReturnedPart;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.PreDeliveryAccessoryRequestRepository;
import com.mekong.workshop.repository.QcInspectionRepository;
import com.mekong.workshop.repository.ServiceBayRepository;
import com.mekong.workshop.repository.ServiceQuotationRepository;
import com.mekong.workshop.repository.WarrantyClaimRepository;
import com.mekong.workshop.repository.WarrantyReturnedPartRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anySet;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class WorkshopReportServiceTest {

    private static final ZoneId VIETNAM_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final Clock FIXED_CLOCK =
            Clock.fixed(Instant.parse("2026-12-21T05:00:00Z"), VIETNAM_ZONE); // 2026-12-21T12:00:00+07:00

    @Mock
    private JobCardRepository jobCardRepository;
    @Mock
    private QcInspectionRepository qcInspectionRepository;
    @Mock
    private ServiceBayRepository serviceBayRepository;
    @Mock
    private JobTaskRepository jobTaskRepository;
    @Mock
    private ServiceQuotationRepository serviceQuotationRepository;
    @Mock
    private PreDeliveryAccessoryRequestRepository preDeliveryRepository;
    @Mock
    private WarrantyClaimRepository warrantyClaimRepository;
    @Mock
    private WarrantyReturnedPartRepository warrantyReturnedPartRepository;

    private WorkshopReportService service;

    @BeforeEach
    void setUp() {
        service = new WorkshopReportService(
                jobCardRepository,
                qcInspectionRepository,
                serviceBayRepository,
                jobTaskRepository,
                serviceQuotationRepository,
                preDeliveryRepository,
                warrantyClaimRepository,
                warrantyReturnedPartRepository,
                FIXED_CLOCK);
    }

    @Test
    void handlesEmptyDatabaseSafelyWithoutDivisionByZero() {
        when(qcInspectionRepository.findByInspectedAtGreaterThanEqualAndInspectedAtLessThan(any(), any()))
                .thenReturn(List.of());
        when(serviceBayRepository.countByActiveTrue()).thenReturn(0L);
        when(serviceBayRepository.countByActiveFalse()).thenReturn(0L);
        when(jobTaskRepository.findDistinctBayIdsByStatusIn(anyList())).thenReturn(List.of());
        when(jobCardRepository.countGroupedByStatus()).thenReturn(List.of());
        when(preDeliveryRepository.countByExecutionStatus("WAITING_PARTS")).thenReturn(0L);
        when(jobCardRepository.findByStatusInAndEndTimeGreaterThanEqualAndEndTimeLessThan(anyCollection(), any(), any()))
                .thenReturn(List.of());
        when(serviceQuotationRepository.sumCustomerSettledRevenue(any(), any())).thenReturn(null);
        when(warrantyClaimRepository.findInPeriod(any(), any())).thenReturn(List.of());

        WorkshopKpiReportDTO kpi = service.getKpiReport(null, null);

        assertThat(kpi.qcQuality().totalQcInspections()).isZero();
        assertThat(kpi.qcQuality().firstTimeRightRate()).isEqualByComparingTo("0.00");
        assertThat(kpi.capacityAndBottlenecks().totalBays()).isZero();
        assertThat(kpi.capacityAndBottlenecks().bayUtilizationRate()).isEqualByComparingTo("0.00");
        assertThat(kpi.cycleTime().completedJobCardsCount()).isZero();
        assertThat(kpi.cycleTime().avgCycleTimeHours()).isEqualByComparingTo("0.00");
        assertThat(kpi.financialReconciliation().customerSettledRevenue()).isEqualByComparingTo("0.00");
        assertThat(kpi.financialReconciliation().totalOemClaimsAmount()).isEqualByComparingTo("0.00");
        assertThat(kpi.financialReconciliation().oemClaimsByStatus())
                .containsOnlyKeys("SUBMITTED", "APPROVED", "PAID");
    }

    @Test
    void computesKpiMetricsAccuratelyAcrossAllFourDimensions() {
        UUID jcFirstPass = UUID.randomUUID();
        UUID jcReworkPass = UUID.randomUUID();
        UUID jcStillFailed = UUID.randomUUID();

        QcInspection qc1 = qc(jcFirstPass, "PASSED", LocalDateTime.of(2026, 12, 10, 10, 0));
        QcInspection qc2Fail = qc(jcReworkPass, "FAILED", LocalDateTime.of(2026, 12, 11, 9, 0));
        QcInspection qc2Pass = qc(jcReworkPass, "PASSED", LocalDateTime.of(2026, 12, 11, 14, 0));
        QcInspection qc3Fail = qc(jcStillFailed, "FAILED", LocalDateTime.of(2026, 12, 12, 11, 0));

        when(qcInspectionRepository.findByInspectedAtGreaterThanEqualAndInspectedAtLessThan(any(), any()))
                .thenReturn(List.of(qc1, qc2Fail, qc2Pass, qc3Fail));
        when(qcInspectionRepository.findByJobCardIdInOrderByInspectedAtAscIdAsc(anyCollection()))
                .thenReturn(List.of(qc1, qc2Fail, qc2Pass));

        when(serviceBayRepository.countByActiveTrue()).thenReturn(20L);
        when(serviceBayRepository.countByActiveFalse()).thenReturn(5L);
        when(jobTaskRepository.findDistinctBayIdsByStatusIn(anyList())).thenReturn(List.of((short) 1, (short) 2, (short) 3, (short) 4, (short) 5));
        when(serviceBayRepository.countByActiveTrueAndIdIn(anySet())).thenReturn(5L);
        when(jobCardRepository.countGroupedByStatus()).thenReturn(List.of(
                new Object[]{"IN_PROGRESS", 4L},
                new Object[]{"WAITING_PARTS", 2L}));
        when(preDeliveryRepository.countByExecutionStatus("WAITING_PARTS")).thenReturn(3L);

        JobCard completed1 = new JobCard();
        completed1.setStartTime(LocalDateTime.of(2026, 12, 10, 8, 0));
        completed1.setEndTime(LocalDateTime.of(2026, 12, 10, 11, 0)); // 3h
        JobCard completed2 = new JobCard();
        completed2.setStartTime(LocalDateTime.of(2026, 12, 11, 8, 0));
        completed2.setEndTime(LocalDateTime.of(2026, 12, 11, 13, 0)); // 5h
        when(jobCardRepository.findByStatusInAndEndTimeGreaterThanEqualAndEndTimeLessThan(anyCollection(), any(), any()))
                .thenReturn(List.of(completed1, completed2));

        when(serviceQuotationRepository.sumCustomerSettledRevenue(any(), any()))
                .thenReturn(new BigDecimal("18500000.00"));

        WarrantyClaim submitted = claim("SUBMITTED", new BigDecimal("1200000.00"), null);
        WarrantyClaim approved = claim("APPROVED", new BigDecimal("2500000.00"), new BigDecimal("2400000.00"));
        WarrantyClaim paid = claim("PAID", new BigDecimal("3100000.00"), new BigDecimal("3000000.00"));
        when(warrantyClaimRepository.findInPeriod(any(), any()))
                .thenReturn(List.of(submitted, approved, paid));

        WorkshopKpiReportDTO kpi = service.getKpiReport("2026-12-01", "2026-12-21");

        assertThat(kpi.qcQuality().totalQcInspections()).isEqualTo(4);
        assertThat(kpi.qcQuality().passedQcInspections()).isEqualTo(2);
        assertThat(kpi.qcQuality().failedQcInspections()).isEqualTo(2);
        assertThat(kpi.qcQuality().evaluatedJobCards()).isEqualTo(3);
        assertThat(kpi.qcQuality().firstTimeRightJobCards()).isEqualTo(1);
        assertThat(kpi.qcQuality().firstTimeRightRate()).isEqualByComparingTo("33.33");

        assertThat(kpi.capacityAndBottlenecks().totalBays()).isEqualTo(25);
        assertThat(kpi.capacityAndBottlenecks().activeBays()).isEqualTo(20);
        assertThat(kpi.capacityAndBottlenecks().busyBays()).isEqualTo(5);
        assertThat(kpi.capacityAndBottlenecks().availableBays()).isEqualTo(15);
        assertThat(kpi.capacityAndBottlenecks().bayUtilizationRate()).isEqualByComparingTo("25.00");
        assertThat(kpi.capacityAndBottlenecks().waitingPartsJobCards()).isEqualTo(2);
        assertThat(kpi.capacityAndBottlenecks().waitingPartsPreDeliveryRequests()).isEqualTo(3);

        assertThat(kpi.cycleTime().completedJobCardsCount()).isEqualTo(2);
        assertThat(kpi.cycleTime().avgCycleTimeHours()).isEqualByComparingTo("4.00");

        assertThat(kpi.financialReconciliation().customerSettledRevenue()).isEqualByComparingTo("18500000.00");
        assertThat(kpi.financialReconciliation().totalOemClaimsCount()).isEqualTo(3);
        assertThat(kpi.financialReconciliation().totalOemClaimsAmount()).isEqualByComparingTo("6600000.00");
        assertThat(kpi.financialReconciliation().oemClaimsByStatus().get("SUBMITTED").totalAmount())
                .isEqualByComparingTo("1200000.00");
        assertThat(kpi.financialReconciliation().oemClaimsByStatus().get("APPROVED").totalAmount())
                .isEqualByComparingTo("2400000.00");
        assertThat(kpi.financialReconciliation().oemClaimsByStatus().get("PAID").totalAmount())
                .isEqualByComparingTo("3000000.00");
    }

    @Test
    void rejectsInvalidDateRangeAndMalformedDateWith400() {
        assertThatThrownBy(() -> service.getKpiReport("2026-12-22", "2026-12-20"))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> {
                    BusinessException biz = (BusinessException) ex;
                    assertThat(biz.getStatus()).isEqualTo(HttpStatus.BAD_REQUEST);
                    assertThat(biz.getCode()).isEqualTo("INVALID_DATE_RANGE");
                });

        assertThatThrownBy(() -> service.getKpiReport("21/12/2026", "2026-12-21"))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> {
                    BusinessException biz = (BusinessException) ex;
                    assertThat(biz.getStatus()).isEqualTo(HttpStatus.BAD_REQUEST);
                    assertThat(biz.getCode()).isEqualTo("INVALID_DATE_FORMAT");
                });
    }

    @Test
    void detectsAllSlaAlertsWithCorrectSeverityAndSummary() {
        UUID overdueJcId = UUID.randomUUID();
        JobCard overdueJc = new JobCard();
        overdueJc.setId(overdueJcId);
        overdueJc.setJobCardNumber("JC-20261220-01");
        overdueJc.setVin("MR2KUAAG2N0056519");
        overdueJc.setStatus("IN_PROGRESS");
        overdueJc.setPromisedAt(LocalDateTime.of(2026, 12, 21, 8, 0)); // 4h overdue

        JobCard waitingPartsJc = new JobCard();
        waitingPartsJc.setId(UUID.randomUUID());
        waitingPartsJc.setJobCardNumber("JC-20261220-02");
        waitingPartsJc.setVin("RL4BZ3CDX00000001");
        waitingPartsJc.setStatus("WAITING_PARTS");
        waitingPartsJc.setStartTime(LocalDateTime.of(2026, 12, 20, 12, 0));

        when(jobCardRepository.findByStatusNotIn(anyCollection()))
                .thenReturn(List.of(overdueJc, waitingPartsJc));

        PreDeliveryAccessoryRequest pda = new PreDeliveryAccessoryRequest();
        pda.setSalesRequestId(UUID.randomUUID());
        pda.setAgreementReference("AG-2026-99");
        pda.setVin("RL4BZ3CDX00000002");
        pda.setConfirmationStatus("CONFIRMED");
        pda.setExecutionStatus("WAITING_PARTS");
        pda.setScheduleChangeReason("Thiếu camera 360");
        pda.setEstimatedCompletionAt(OffsetDateTime.parse("2026-12-21T09:00:00+07:00")); // 3h overdue
        pda.setUpdatedAt(OffsetDateTime.parse("2026-12-20T15:00:00+07:00"));

        PreDeliveryAccessoryRequest rejectedPda = new PreDeliveryAccessoryRequest();
        rejectedPda.setSalesRequestId(UUID.randomUUID());
        rejectedPda.setConfirmationStatus("REJECTED");
        rejectedPda.setExecutionStatus("NOT_STARTED");
        rejectedPda.setEstimatedCompletionAt(OffsetDateTime.parse("2026-12-19T09:00:00+07:00"));

        when(preDeliveryRepository.findByExecutionStatusNotIn(anyCollection()))
                .thenReturn(List.of(pda, rejectedPda));

        ServiceQuotation sentQuotation = new ServiceQuotation();
        sentQuotation.setId(UUID.randomUUID());
        sentQuotation.setJobCardId(overdueJcId);
        sentQuotation.setQuotationVersion(2);
        sentQuotation.setStatus("SENT_TO_CUSTOMER");
        sentQuotation.setSentAt(LocalDateTime.of(2026, 12, 20, 6, 0)); // 30h waiting -> MEDIUM
        when(serviceQuotationRepository.findCurrentSentBefore(any())).thenReturn(List.of(sentQuotation));
        when(jobCardRepository.findAllById(anyCollection())).thenReturn(List.of(overdueJc));

        WarrantyReturnedPart returnedPart = new WarrantyReturnedPart();
        returnedPart.setId(UUID.randomUUID());
        returnedPart.setWarrantyClaimId(701L);
        returnedPart.setJobCardId(overdueJcId);
        returnedPart.setPartNumber("AIRBAG-MODULE-01");
        returnedPart.setPartName("Cụm túi khí Takata");
        returnedPart.setReturnStatus("PENDING_RETURN");
        returnedPart.setCreatedAt(OffsetDateTime.parse("2026-12-16T10:00:00+07:00")); // 5 days -> MEDIUM
        when(warrantyReturnedPartRepository.findByReturnStatusAndCreatedAtBeforeOrderByCreatedAtAsc(
                eq("PENDING_RETURN"), any())).thenReturn(List.of(returnedPart));
        when(warrantyClaimRepository.findAllById(anyCollection())).thenReturn(List.of());

        WorkshopSlaAlertsDTO result = service.getSlaAlerts();

        assertThat(result.summary().totalAlerts()).isEqualTo(6);
        assertThat(result.summary().highSeverityCount()).isEqualTo(4);
        assertThat(result.summary().mediumSeverityCount()).isEqualTo(2);
        assertThat(result.summary().byType())
                .containsEntry(WorkshopReportService.ALERT_JOB_CARD_OVERDUE, 1)
                .containsEntry(WorkshopReportService.ALERT_JOB_CARD_WAITING_PARTS, 1)
                .containsEntry(WorkshopReportService.ALERT_PRE_DELIVERY_WAITING_PARTS, 1)
                .containsEntry(WorkshopReportService.ALERT_PRE_DELIVERY_OVERDUE, 1)
                .containsEntry(WorkshopReportService.ALERT_QUOTATION_PENDING_RESPONSE, 1)
                .containsEntry(WorkshopReportService.ALERT_RETURNED_PART_PENDING_OVERDUE, 1);
        assertThat(result.alerts().subList(0, 4))
                .allMatch(alert -> "HIGH".equals(alert.severity()));
        assertThat(result.alerts().subList(4, 6))
                .allMatch(alert -> "MEDIUM".equals(alert.severity()));
    }

    private QcInspection qc(UUID jobCardId, String result, LocalDateTime inspectedAt) {
        QcInspection qc = new QcInspection();
        qc.setId(UUID.randomUUID());
        qc.setJobCardId(jobCardId);
        qc.setResult(result);
        qc.setInspectedAt(inspectedAt);
        return qc;
    }

    private WarrantyClaim claim(String status, BigDecimal claimed, BigDecimal approved) {
        WarrantyClaim claim = new WarrantyClaim();
        claim.setStatus(status);
        claim.setClaimedAmount(claimed);
        claim.setApprovedAmount(approved);
        return claim;
    }
}
