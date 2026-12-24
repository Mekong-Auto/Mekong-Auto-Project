package com.mekong.workshop.service;

import com.mekong.workshop.dto.WorkshopKpiReportDTO;
import com.mekong.workshop.dto.WorkshopSlaAlertsDTO;
import com.mekong.workshop.dto.WorkshopVehicleHistoryPageDTO;
import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.JobCardStatusHistory;
import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.entity.PreDeliveryAccessoryRequest;
import com.mekong.workshop.entity.QcInspection;
import com.mekong.workshop.entity.Reception;
import com.mekong.workshop.entity.ServiceBay;
import com.mekong.workshop.entity.ServiceQuotation;
import com.mekong.workshop.entity.WarrantyClaim;
import com.mekong.workshop.entity.WarrantyReturnedPart;
import com.mekong.workshop.entity.WorkshopPersonnel;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.JobCardStatusHistoryRepository;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.PreDeliveryAccessoryRequestRepository;
import com.mekong.workshop.repository.QcInspectionRepository;
import com.mekong.workshop.repository.ReceptionRepository;
import com.mekong.workshop.repository.ServiceBayRepository;
import com.mekong.workshop.repository.ServiceQuotationRepository;
import com.mekong.workshop.repository.WarrantyClaimRepository;
import com.mekong.workshop.repository.WarrantyReturnedPartRepository;
import com.mekong.workshop.repository.WorkshopPersonnelRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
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
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anySet;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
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
    @Mock
    private CustomerVehicleRepository customerVehicleRepository;
    @Mock
    private ReceptionRepository receptionRepository;
    @Mock
    private JobCardStatusHistoryRepository jobCardStatusHistoryRepository;
    @Mock
    private WorkshopPersonnelRepository workshopPersonnelRepository;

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
                customerVehicleRepository,
                receptionRepository,
                jobCardStatusHistoryRepository,
                workshopPersonnelRepository,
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
        when(jobCardRepository.findByCreatedAtGreaterThanEqualAndCreatedAtLessThan(any(), any()))
                .thenReturn(List.of());
        when(serviceQuotationRepository.sumCustomerSettledRevenue(any(), any())).thenReturn(null);
        when(serviceQuotationRepository.findCustomerSettledRevenueEntries(any(), any())).thenReturn(List.of());
        when(warrantyClaimRepository.findInPeriod(any(), any())).thenReturn(List.of());

        WorkshopKpiReportDTO kpi = service.getKpiReport(null, null);

        assertThat(kpi.generatedAt()).isEqualTo(OffsetDateTime.parse("2026-12-21T12:00:00+07:00"));
        assertThat(kpi.groupByApplied()).isEqualTo("DAY");
        assertThat(kpi.trend()).hasSize(31);
        assertThat(kpi.trend()).allMatch(b -> b.intakeJobCardsCount() == 0
                && b.completedJobCardsCount() == 0
                && b.customerSettledRevenue().compareTo(BigDecimal.ZERO) == 0);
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
    void computesKpiMetricsAndDailyTrendAccurately() {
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
        when(jobTaskRepository.findDistinctBayIdsByStatusIn(anyList()))
                .thenReturn(List.of((short) 1, (short) 2, (short) 3, (short) 4, (short) 5));
        when(serviceBayRepository.countByActiveTrueAndIdIn(anySet())).thenReturn(5L);
        when(jobCardRepository.countGroupedByStatus()).thenReturn(List.of(
                new Object[]{"IN_PROGRESS", 4L},
                new Object[]{"WAITING_PARTS", 2L}));
        when(preDeliveryRepository.countByExecutionStatus("WAITING_PARTS")).thenReturn(3L);

        JobCard completed1 = new JobCard();
        completed1.setCreatedAt(LocalDateTime.of(2026, 12, 10, 7, 30));
        completed1.setStartTime(LocalDateTime.of(2026, 12, 10, 8, 0));
        completed1.setEndTime(LocalDateTime.of(2026, 12, 10, 11, 0)); // 3h
        JobCard completed2 = new JobCard();
        completed2.setCreatedAt(LocalDateTime.of(2026, 12, 11, 7, 45));
        completed2.setStartTime(LocalDateTime.of(2026, 12, 11, 8, 0));
        completed2.setEndTime(LocalDateTime.of(2026, 12, 11, 13, 0)); // 5h
        when(jobCardRepository.findByStatusInAndEndTimeGreaterThanEqualAndEndTimeLessThan(anyCollection(), any(), any()))
                .thenReturn(List.of(completed1, completed2));
        when(jobCardRepository.findByCreatedAtGreaterThanEqualAndCreatedAtLessThan(any(), any()))
                .thenReturn(List.of(completed1, completed2));

        when(serviceQuotationRepository.sumCustomerSettledRevenue(any(), any()))
                .thenReturn(new BigDecimal("18500000.00"));
        when(serviceQuotationRepository.findCustomerSettledRevenueEntries(any(), any()))
                .thenReturn(List.of(
                        new Object[]{Timestamp.valueOf(LocalDateTime.of(2026, 12, 10, 11, 0)), new BigDecimal("654500.00")},
                        new Object[]{Timestamp.valueOf(LocalDateTime.of(2026, 12, 11, 13, 0)), new BigDecimal("17845500.00")}));

        WarrantyClaim submitted = claim("SUBMITTED", new BigDecimal("1200000.00"), null);
        WarrantyClaim approved = claim("APPROVED", new BigDecimal("2500000.00"), new BigDecimal("2400000.00"));
        WarrantyClaim paid = claim("PAID", new BigDecimal("3100000.00"), new BigDecimal("3000000.00"));
        when(warrantyClaimRepository.findInPeriod(any(), any()))
                .thenReturn(List.of(submitted, approved, paid));

        WorkshopKpiReportDTO kpi = service.getKpiReport("2026-12-10", "2026-12-12", "DAY");

        assertThat(kpi.groupByApplied()).isEqualTo("DAY");
        assertThat(kpi.trend()).hasSize(3);
        assertThat(kpi.trend().get(0).bucketLabel()).isEqualTo("2026-12-10");
        assertThat(kpi.trend().get(0).intakeJobCardsCount()).isEqualTo(1);
        assertThat(kpi.trend().get(0).completedJobCardsCount()).isEqualTo(1);
        assertThat(kpi.trend().get(0).qcPassedCount()).isEqualTo(1);
        assertThat(kpi.trend().get(0).customerSettledRevenue()).isEqualByComparingTo("654500.00");
        assertThat(kpi.trend().get(1).bucketLabel()).isEqualTo("2026-12-11");
        assertThat(kpi.trend().get(1).qcPassedCount()).isEqualTo(1);
        assertThat(kpi.trend().get(1).qcFailedCount()).isEqualTo(1);
        assertThat(kpi.trend().get(1).customerSettledRevenue()).isEqualByComparingTo("17845500.00");
        assertThat(kpi.trend().get(2).bucketLabel()).isEqualTo("2026-12-12");
        assertThat(kpi.trend().get(2).qcFailedCount()).isEqualTo(1);
        assertThat(kpi.trend().get(2).customerSettledRevenue()).isEqualByComparingTo("0.00");

        BigDecimal trendRevenueSum = kpi.trend().stream()
                .map(WorkshopKpiReportDTO.TrendBucket::customerSettledRevenue)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        assertThat(trendRevenueSum)
                .isEqualByComparingTo(kpi.financialReconciliation().customerSettledRevenue());

        assertThat(kpi.qcQuality().firstTimeRightRate()).isEqualByComparingTo("33.33");
        assertThat(kpi.capacityAndBottlenecks().bayUtilizationRate()).isEqualByComparingTo("25.00");
        assertThat(kpi.cycleTime().avgCycleTimeHours()).isEqualByComparingTo("4.00");
        assertThat(kpi.financialReconciliation().totalOemClaimsAmount()).isEqualByComparingTo("6600000.00");
    }

    @Test
    void autoGroupByUsesHourForShortRangesAndRejectsInvalidGroupBy() {
        when(qcInspectionRepository.findByInspectedAtGreaterThanEqualAndInspectedAtLessThan(any(), any()))
                .thenReturn(List.of(qc(UUID.randomUUID(), "PASSED", LocalDateTime.of(2026, 12, 21, 9, 25))));
        when(qcInspectionRepository.findByJobCardIdInOrderByInspectedAtAscIdAsc(anyCollection()))
                .thenReturn(List.of());
        when(serviceBayRepository.countByActiveTrue()).thenReturn(10L);
        when(serviceBayRepository.countByActiveFalse()).thenReturn(0L);
        when(jobTaskRepository.findDistinctBayIdsByStatusIn(anyList())).thenReturn(List.of());
        when(jobCardRepository.countGroupedByStatus()).thenReturn(List.of());
        when(preDeliveryRepository.countByExecutionStatus("WAITING_PARTS")).thenReturn(0L);
        when(jobCardRepository.findByStatusInAndEndTimeGreaterThanEqualAndEndTimeLessThan(anyCollection(), any(), any()))
                .thenReturn(List.of());
        JobCard intakeAt9 = new JobCard();
        intakeAt9.setCreatedAt(LocalDateTime.of(2026, 12, 21, 9, 10));
        when(jobCardRepository.findByCreatedAtGreaterThanEqualAndCreatedAtLessThan(any(), any()))
                .thenReturn(List.of(intakeAt9));
        when(serviceQuotationRepository.sumCustomerSettledRevenue(any(), any())).thenReturn(new BigDecimal("654500.00"));
        when(serviceQuotationRepository.findCustomerSettledRevenueEntries(any(), any()))
                .thenReturn(List.<Object[]>of(new Object[]{LocalDateTime.of(2026, 12, 21, 9, 45), new BigDecimal("654500.00")}));
        when(warrantyClaimRepository.findInPeriod(any(), any())).thenReturn(List.of());

        WorkshopKpiReportDTO hourlyKpi = service.getKpiReport(
                "2026-12-21T08:00:00+07:00", "2026-12-21T11:00:00+07:00", "AUTO");

        assertThat(hourlyKpi.groupByApplied()).isEqualTo("HOUR");
        assertThat(hourlyKpi.trend()).hasSize(4); // 08:00, 09:00, 10:00, 11:00
        assertThat(hourlyKpi.trend().get(0).bucketLabel()).isEqualTo("2026-12-21 08:00");
        assertThat(hourlyKpi.trend().get(0).intakeJobCardsCount()).isZero();
        assertThat(hourlyKpi.trend().get(1).bucketLabel()).isEqualTo("2026-12-21 09:00");
        assertThat(hourlyKpi.trend().get(1).intakeJobCardsCount()).isEqualTo(1);
        assertThat(hourlyKpi.trend().get(1).qcPassedCount()).isEqualTo(1);
        assertThat(hourlyKpi.trend().get(1).customerSettledRevenue()).isEqualByComparingTo("654500.00");

        assertThatThrownBy(() -> service.getKpiReport("2026-12-01", "2026-12-21", "WEEK"))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> {
                    BusinessException biz = (BusinessException) ex;
                    assertThat(biz.getStatus()).isEqualTo(HttpStatus.BAD_REQUEST);
                    assertThat(biz.getCode()).isEqualTo("INVALID_GROUP_BY");
                });

        assertThatThrownBy(() -> service.getKpiReport("2026-12-01", "2026-12-21", "HOUR"))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> {
                    BusinessException biz = (BusinessException) ex;
                    assertThat(biz.getStatus()).isEqualTo(HttpStatus.BAD_REQUEST);
                    assertThat(biz.getCode()).isEqualTo("INVALID_DATE_RANGE_FOR_HOURLY_GROUP");
                });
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
    void buildsPaginatedVehicleHistoryWithBatchLookupsAndValidatesPagination() {
        UUID advisorId = UUID.randomUUID();
        UUID techId = UUID.randomUUID();
        UUID receptionId = UUID.randomUUID();
        UUID customerJcId = UUID.randomUUID();
        UUID recallJcId = UUID.randomUUID();

        JobCard customerJc = new JobCard();
        customerJc.setId(customerJcId);
        customerJc.setJobCardNumber("JC-20261219-D1E56B71");
        customerJc.setReceptionId(receptionId);
        customerJc.setVin("MR2KUAAG2N0056519");
        customerJc.setServiceAdvisorId(advisorId);
        customerJc.setPrimaryBayId((short) 2);
        customerJc.setServiceType("GENERAL_REPAIR");
        customerJc.setBillingMode("CUSTOMER_PAY");
        customerJc.setStatus("COMPLETED");
        customerJc.setCreatedAt(LocalDateTime.of(2026, 12, 19, 8, 15));
        customerJc.setStartTime(LocalDateTime.of(2026, 12, 19, 9, 0));
        customerJc.setPromisedAt(LocalDateTime.of(2026, 12, 19, 14, 0));
        customerJc.setEndTime(LocalDateTime.of(2026, 12, 19, 11, 30));

        JobCard recallJc = new JobCard();
        recallJc.setId(recallJcId);
        recallJc.setJobCardNumber("JC-20261219-RECALL");
        recallJc.setVin("RL4BZ3CDX00000001");
        recallJc.setServiceAdvisorId(advisorId);
        recallJc.setServiceType("RECALL_SERVICE");
        recallJc.setBillingMode("RECALL_ONLY");
        recallJc.setStatus("COMPLETED");
        recallJc.setCreatedAt(LocalDateTime.of(2026, 12, 19, 7, 30));
        recallJc.setStartTime(LocalDateTime.of(2026, 12, 19, 8, 0));
        recallJc.setEndTime(LocalDateTime.of(2026, 12, 19, 9, 0));

        when(jobCardRepository.findForVehicleHistoryReport(
                any(), any(), anyBoolean(), anyString(), anyBoolean(), anyString(), anyBoolean(), anyString(), any()))
                .thenReturn(new PageImpl<>(List.of(customerJc, recallJc), PageRequest.of(0, 20), 2));

        CustomerVehicle v1 = new CustomerVehicle();
        v1.setVin("MR2KUAAG2N0056519");
        v1.setLicensePlate("60A-565.19");
        v1.setBrand("Toyota");
        v1.setModel("Corolla Cross");
        v1.setVariant("1.8HEV");
        v1.setCustomerName("Nguyễn Văn An");
        when(customerVehicleRepository.findByVinIn(anyList())).thenReturn(List.of(v1));

        Reception reception = new Reception();
        reception.setId(receptionId);
        reception.setReceivedAt(LocalDateTime.of(2026, 12, 19, 8, 5));
        when(receptionRepository.findAllById(anyCollection())).thenReturn(List.of(reception));

        QcInspection qcPassed = qc(customerJcId, "PASSED", LocalDateTime.of(2026, 12, 19, 11, 20));
        when(qcInspectionRepository.findByJobCardIdInOrderByInspectedAtAscIdAsc(anyCollection()))
                .thenReturn(List.of(qcPassed));

        JobCardStatusHistory handover = new JobCardStatusHistory();
        handover.setJobCardId(customerJcId);
        handover.setStatus("COMPLETED");
        handover.setChangedAt(LocalDateTime.of(2026, 12, 19, 11, 45));
        when(jobCardStatusHistoryRepository.findByJobCardIdInOrderByChangedAtAscIdAsc(anyList()))
                .thenReturn(List.of(handover));

        JobTask task = new JobTask();
        task.setId(UUID.randomUUID());
        task.setJobCardId(customerJcId);
        task.setBayId((short) 2);
        task.setTechnicianId(techId);
        task.setStatus("FINISHED");
        when(jobTaskRepository.findByJobCardIdIn(anyList())).thenReturn(List.of(task));

        ServiceBay bay = new ServiceBay();
        bay.setId((short) 2);
        bay.setBayNumber("BAY-02");
        when(serviceBayRepository.findAllById(anyCollection())).thenReturn(List.of(bay));

        WorkshopPersonnel advisor = new WorkshopPersonnel();
        advisor.setId(advisorId);
        advisor.setFullName("Cố vấn A");
        WorkshopPersonnel tech = new WorkshopPersonnel();
        tech.setId(techId);
        tech.setFullName("Kỹ thuật viên B");
        when(workshopPersonnelRepository.findAllById(anyCollection())).thenReturn(List.of(advisor, tech));

        ServiceQuotation q1 = new ServiceQuotation();
        q1.setJobCardId(customerJcId);
        q1.setQuotationVersion(1);
        q1.setStatus("APPROVED");
        q1.setGrandTotal(new BigDecimal("654500.00"));
        ServiceQuotation qRecall = new ServiceQuotation();
        qRecall.setJobCardId(recallJcId);
        qRecall.setQuotationVersion(1);
        qRecall.setStatus("APPROVED");
        qRecall.setGrandTotal(new BigDecimal("999999.00")); // must still be 0.00 for RECALL_ONLY
        when(serviceQuotationRepository.findByJobCardIdInAndStatusIn(anyCollection(), anyCollection()))
                .thenReturn(List.of(q1, qRecall));

        WarrantyClaim recallClaim = claim("PAID", new BigDecimal("1800000.00"), new BigDecimal("1750000.00"));
        recallClaim.setJobCardId(recallJcId);
        when(warrantyClaimRepository.findByJobCardIdIn(anyCollection())).thenReturn(List.of(recallClaim));

        WorkshopVehicleHistoryPageDTO result = service.getVehicleHistory(
                "2026-12-18", "2026-12-21", null, null, null, 0, 20);

        assertThat(result.generatedAt()).isEqualTo(OffsetDateTime.parse("2026-12-21T12:00:00+07:00"));
        assertThat(result.totalElements()).isEqualTo(2);
        assertThat(result.items()).hasSize(2);

        WorkshopVehicleHistoryPageDTO.VehicleHistoryItem item1 = result.items().get(0);
        assertThat(item1.jobCardCode()).isEqualTo("JC-20261219-D1E56B71");
        assertThat(item1.licensePlate()).isEqualTo("60A-565.19");
        assertThat(item1.vehicleModel()).isEqualTo("Toyota Corolla Cross 1.8HEV");
        assertThat(item1.receivedAt()).isEqualTo(OffsetDateTime.parse("2026-12-19T08:05:00+07:00"));
        assertThat(item1.handoverAt()).isEqualTo(OffsetDateTime.parse("2026-12-19T11:45:00+07:00"));
        assertThat(item1.qcResult()).isEqualTo("PASSED");
        assertThat(item1.cycleTimeMinutes()).isEqualTo(150L);
        assertThat(item1.bayCode()).isEqualTo("BAY-02");
        assertThat(item1.bayName()).isEqualTo("Khoang BAY-02");
        assertThat(item1.serviceAdvisorName()).isEqualTo("Cố vấn A");
        assertThat(item1.technicianNames()).containsExactly("Kỹ thuật viên B");
        assertThat(item1.customerAmount()).isEqualByComparingTo("654500.00");
        assertThat(item1.oemClaimAmount()).isEqualByComparingTo("0.00");

        WorkshopVehicleHistoryPageDTO.VehicleHistoryItem item2 = result.items().get(1);
        assertThat(item2.customerAmount()).isEqualByComparingTo("0.00");
        assertThat(item2.oemClaimAmount()).isEqualByComparingTo("1750000.00");

        // Verify strictly 1 batch query per table (zero N+1)
        verify(customerVehicleRepository, times(1)).findByVinIn(anyList());
        verify(qcInspectionRepository, times(1)).findByJobCardIdInOrderByInspectedAtAscIdAsc(anyCollection());
        verify(jobTaskRepository, times(1)).findByJobCardIdIn(anyList());
        verify(serviceQuotationRepository, times(1)).findByJobCardIdInAndStatusIn(anyCollection(), anyCollection());
        verify(warrantyClaimRepository, times(1)).findByJobCardIdIn(anyCollection());

        assertThatThrownBy(() -> service.getVehicleHistory(null, null, null, null, null, -1, 20))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getCode()).isEqualTo("INVALID_PAGINATION"));
        assertThatThrownBy(() -> service.getVehicleHistory(null, null, null, null, null, 0, 101))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getCode()).isEqualTo("INVALID_PAGINATION"));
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

        assertThat(result.generatedAt()).isEqualTo(OffsetDateTime.parse("2026-12-21T12:00:00+07:00"));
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

    @Test
    void exportsVehicleHistoryCsvWith5000CapUtf8BomAndValidatesDateRange() {
        UUID jcId = UUID.randomUUID();
        JobCard card = new JobCard();
        card.setId(jcId);
        card.setJobCardNumber("JC-20261219-EXP01");
        card.setVin("MR2KUAAG2N0056519");
        card.setServiceType("GENERAL_REPAIR");
        card.setBillingMode("CUSTOMER_PAY");
        card.setStatus("COMPLETED");
        card.setCreatedAt(LocalDateTime.of(2026, 12, 19, 8, 15));
        card.setStartTime(LocalDateTime.of(2026, 12, 19, 9, 0));
        card.setEndTime(LocalDateTime.of(2026, 12, 19, 10, 30));

        when(jobCardRepository.findForVehicleHistoryReport(
                any(), any(), anyBoolean(), anyString(), anyBoolean(), anyString(), anyBoolean(), anyString(),
                eq(PageRequest.of(0, WorkshopReportService.MAX_CSV_EXPORT_RECORDS))))
                .thenReturn(new PageImpl<>(List.of(card), PageRequest.of(0, WorkshopReportService.MAX_CSV_EXPORT_RECORDS), 1));
        when(customerVehicleRepository.findByVinIn(anyList())).thenReturn(List.of());
        when(qcInspectionRepository.findByJobCardIdInOrderByInspectedAtAscIdAsc(anyCollection())).thenReturn(List.of());
        when(jobCardStatusHistoryRepository.findByJobCardIdInOrderByChangedAtAscIdAsc(anyList())).thenReturn(List.of());
        when(jobTaskRepository.findByJobCardIdIn(anyList())).thenReturn(List.of());
        when(serviceQuotationRepository.findByJobCardIdInAndStatusIn(anyCollection(), anyCollection())).thenReturn(List.of());
        when(warrantyClaimRepository.findByJobCardIdIn(anyCollection())).thenReturn(List.of());

        WorkshopReportService.CsvExportResult export = service.exportVehicleHistoryCsv(
                "2026-12-18", "2026-12-21", null, null, null);

        assertThat(export.filename()).isEqualTo("workshop-vehicle-history-2026-12-18_2026-12-21.csv");
        assertThat(export.content()[0]).isEqualTo((byte) 0xEF);
        assertThat(export.content()[1]).isEqualTo((byte) 0xBB);
        assertThat(export.content()[2]).isEqualTo((byte) 0xBF);
        String csv = new String(export.content(), StandardCharsets.UTF_8);
        assertThat(csv)
                .contains("Mã phiếu,Số khung (VIN),Biển số,Dòng xe,Khách hàng")
                .contains("JC-20261219-EXP01,MR2KUAAG2N0056519");

        verify(jobCardRepository, times(1)).findForVehicleHistoryReport(
                any(), any(), eq(false), eq("%"), eq(false), eq(""), eq(false), eq(""),
                eq(PageRequest.of(0, 5000)));

        assertThatThrownBy(() -> service.exportVehicleHistoryCsv("2026-12-22", "2026-12-18", null, null, null))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getCode()).isEqualTo("INVALID_DATE_RANGE"));
    }

    @Test
    void exportsKpiCsvWithUtf8BomAndRejectsHourlyRangeOverSevenDays() {
        when(qcInspectionRepository.findByInspectedAtGreaterThanEqualAndInspectedAtLessThan(any(), any()))
                .thenReturn(List.of());
        when(serviceBayRepository.countByActiveTrue()).thenReturn(10L);
        when(serviceBayRepository.countByActiveFalse()).thenReturn(0L);
        when(jobTaskRepository.findDistinctBayIdsByStatusIn(anyList())).thenReturn(List.of());
        when(jobCardRepository.countGroupedByStatus()).thenReturn(List.of());
        when(preDeliveryRepository.countByExecutionStatus("WAITING_PARTS")).thenReturn(0L);
        when(jobCardRepository.findByStatusInAndEndTimeGreaterThanEqualAndEndTimeLessThan(anyCollection(), any(), any()))
                .thenReturn(List.of());
        when(jobCardRepository.findByCreatedAtGreaterThanEqualAndCreatedAtLessThan(any(), any()))
                .thenReturn(List.of());
        when(serviceQuotationRepository.sumCustomerSettledRevenue(any(), any())).thenReturn(new BigDecimal("654500.00"));
        when(serviceQuotationRepository.findCustomerSettledRevenueEntries(any(), any()))
                .thenReturn(List.<Object[]>of(new Object[]{
                        Timestamp.valueOf(LocalDateTime.of(2026, 12, 10, 11, 0)), new BigDecimal("654500.00")}));
        when(warrantyClaimRepository.findInPeriod(any(), any())).thenReturn(List.of());

        WorkshopReportService.CsvExportResult export = service.exportKpiCsv("2026-12-10", "2026-12-12", "DAY");

        assertThat(export.filename()).isEqualTo("workshop-kpi-2026-12-10_2026-12-12.csv");
        assertThat(export.content()[0]).isEqualTo((byte) 0xEF);
        assertThat(export.content()[1]).isEqualTo((byte) 0xBB);
        assertThat(export.content()[2]).isEqualTo((byte) 0xBF);
        String csv = new String(export.content(), StandardCharsets.UTF_8);
        assertThat(csv)
                .contains("BẢNG TỔNG HỢP KPI VẬN HÀNH XƯỞNG")
                .contains("2026-12-21T12:00:00+07:00")
                .contains("CHI TIẾT CHUỖI XU HƯỚNG (TREND)")
                .contains("2026-12-10")
                .contains("654500.00");

        assertThatThrownBy(() -> service.exportKpiCsv("2026-12-01", "2026-12-21", "HOUR"))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> {
                    BusinessException biz = (BusinessException) ex;
                    assertThat(biz.getStatus()).isEqualTo(HttpStatus.BAD_REQUEST);
                    assertThat(biz.getCode()).isEqualTo("INVALID_DATE_RANGE_FOR_HOURLY_GROUP");
                });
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
