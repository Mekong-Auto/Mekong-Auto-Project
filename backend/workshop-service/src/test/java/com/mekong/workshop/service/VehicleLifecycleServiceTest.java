package com.mekong.workshop.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.dto.VehicleLifecycleDTO;
import com.mekong.workshop.dto.WarrantyPolicyResponseDTO;
import com.mekong.workshop.entity.Appointment;
import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.JobCardStatusHistory;
import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.entity.PreDeliveryAccessoryRequest;
import com.mekong.workshop.entity.QcInspection;
import com.mekong.workshop.entity.RecallCampaignEntity;
import com.mekong.workshop.entity.RecallCampaignVin;
import com.mekong.workshop.entity.Reception;
import com.mekong.workshop.entity.ServiceBay;
import com.mekong.workshop.entity.ServiceQuotation;
import com.mekong.workshop.entity.VehicleOwnershipHistory;
import com.mekong.workshop.entity.WarrantyClaim;
import com.mekong.workshop.entity.WarrantyReturnedPart;
import com.mekong.workshop.entity.WorkshopDeliverySyncRecord;
import com.mekong.workshop.entity.WorkshopPersonnel;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.repository.AppointmentRepository;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.JobCardStatusHistoryRepository;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.PreDeliveryAccessoryRequestRepository;
import com.mekong.workshop.repository.QcInspectionRepository;
import com.mekong.workshop.repository.RecallCampaignRepository;
import com.mekong.workshop.repository.RecallCampaignVinRepository;
import com.mekong.workshop.repository.ReceptionRepository;
import com.mekong.workshop.repository.ServiceBayRepository;
import com.mekong.workshop.repository.ServiceQuotationRepository;
import com.mekong.workshop.repository.VehicleOwnershipHistoryRepository;
import com.mekong.workshop.repository.WarrantyClaimRepository;
import com.mekong.workshop.repository.WarrantyReturnedPartRepository;
import com.mekong.workshop.repository.WorkshopDeliverySyncRecordRepository;
import com.mekong.workshop.repository.WorkshopPersonnelRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class VehicleLifecycleServiceTest {

    private static final String VIN = "MR2KUAAG2N0056519";
    private static final UUID OWNER_ID = UUID.fromString("11111111-1111-4111-8111-111111111201");
    private static final UUID OTHER_CUSTOMER_ID = UUID.fromString("11111111-1111-4111-8111-111111111202");
    private static final UUID ADVISOR_ID = UUID.fromString("11111111-1111-4111-8111-111111111103");
    private static final UUID TECH_ID = UUID.fromString("11111111-1111-4111-8111-111111111111");
    private static final ZoneId VIETNAM_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final Clock FIXED_CLOCK =
            Clock.fixed(Instant.parse("2026-12-21T05:00:00Z"), VIETNAM_ZONE);

    @Mock
    private CustomerVehicleRepository customerVehicleRepository;
    @Mock
    private WarrantyPolicySummaryService warrantyPolicySummaryService;
    @Mock
    private WorkshopDeliverySyncRecordRepository deliverySyncRecordRepository;
    @Mock
    private PreDeliveryAccessoryRequestRepository preDeliveryRepository;
    @Mock
    private VehicleOwnershipHistoryRepository ownershipHistoryRepository;
    @Mock
    private AppointmentRepository appointmentRepository;
    @Mock
    private JobCardRepository jobCardRepository;
    @Mock
    private ServiceQuotationRepository serviceQuotationRepository;
    @Mock
    private RecallCampaignVinRepository recallCampaignVinRepository;
    @Mock
    private RecallCampaignRepository recallCampaignRepository;
    @Mock
    private WarrantyClaimRepository warrantyClaimRepository;
    @Mock
    private WarrantyReturnedPartRepository warrantyReturnedPartRepository;
    @Mock
    private QcInspectionRepository qcInspectionRepository;
    @Mock
    private JobCardStatusHistoryRepository jobCardStatusHistoryRepository;
    @Mock
    private JobTaskRepository jobTaskRepository;
    @Mock
    private ReceptionRepository receptionRepository;
    @Mock
    private ServiceBayRepository serviceBayRepository;
    @Mock
    private WorkshopPersonnelRepository workshopPersonnelRepository;

    private VehicleLifecycleService service;

    @BeforeEach
    void setUp() {
        service = new VehicleLifecycleService(
                customerVehicleRepository,
                warrantyPolicySummaryService,
                deliverySyncRecordRepository,
                preDeliveryRepository,
                ownershipHistoryRepository,
                appointmentRepository,
                jobCardRepository,
                serviceQuotationRepository,
                recallCampaignVinRepository,
                recallCampaignRepository,
                warrantyClaimRepository,
                warrantyReturnedPartRepository,
                qcInspectionRepository,
                jobCardStatusHistoryRepository,
                jobTaskRepository,
                receptionRepository,
                serviceBayRepository,
                workshopPersonnelRepository,
                new ObjectMapper(),
                FIXED_CLOCK);
    }

    @Test
    void aggregatesAllEightLifecycleSourcesWithDetailedTimelineAndZeroNPlusOne() {
        CustomerVehicle vehicle = sampleVehicle();
        when(customerVehicleRepository.findById(VIN)).thenReturn(Optional.of(vehicle));
        when(warrantyPolicySummaryService.forVehicle(vehicle)).thenReturn(
                new WarrantyPolicyResponseDTO(true, LocalDate.of(2029, 1, 10), 100_000, 12_500, 87_500, "ELIGIBLE"));

        WorkshopDeliverySyncRecord syncRecord = new WorkshopDeliverySyncRecord();
        syncRecord.setHandoverId(UUID.randomUUID());
        syncRecord.setContractId(UUID.randomUUID());
        syncRecord.setVin(VIN);
        syncRecord.setHandoverDate(OffsetDateTime.parse("2026-01-10T10:00:00+07:00"));
        syncRecord.setOdometerAtHandover(15);
        syncRecord.setSyncStatus("SYNCED");
        syncRecord.setWarrantyPolicyCode("WP-COROLLA-CROSS");
        when(deliverySyncRecordRepository.findByVinOrderByHandoverDateDesc(VIN)).thenReturn(List.of(syncRecord));

        PreDeliveryAccessoryRequest preDelivery = new PreDeliveryAccessoryRequest();
        preDelivery.setSalesRequestId(UUID.randomUUID());
        preDelivery.setContractId(syncRecord.getContractId());
        preDelivery.setVin(VIN);
        preDelivery.setAgreementReference("AG-2026-001");
        preDelivery.setConfirmationStatus("CONFIRMED");
        preDelivery.setExecutionStatus("WAITING_PARTS");
        preDelivery.setQcStatus("PENDING");
        preDelivery.setCreatedAt(OffsetDateTime.parse("2026-01-07T08:00:00+07:00"));
        preDelivery.setEstimatedStartAt(OffsetDateTime.parse("2026-01-08T09:00:00+07:00"));
        preDelivery.setEstimatedCompletionAt(OffsetDateTime.parse("2026-01-09T17:00:00+07:00"));
        preDelivery.setPartsEta(OffsetDateTime.parse("2026-01-09T11:00:00+07:00"));
        preDelivery.setShortageItems("[{\"partNumber\":\"ACC-CAM360-01\",\"missingQuantity\":1}]");
        preDelivery.setUpdatedAt(OffsetDateTime.parse("2026-01-08T15:00:00+07:00"));
        when(preDeliveryRepository.findByVinOrderByCreatedAtDesc(VIN)).thenReturn(List.of(preDelivery));

        VehicleOwnershipHistory transfer = new VehicleOwnershipHistory();
        transfer.setId(UUID.randomUUID());
        transfer.setVin(VIN);
        transfer.setFromCustomerId(OTHER_CUSTOMER_ID);
        transfer.setFromCustomerName("Chủ cũ");
        transfer.setToCustomerId(OWNER_ID);
        transfer.setToCustomerName("Nguyễn Văn An");
        transfer.setTransferredAt(OffsetDateTime.parse("2026-06-01T09:00:00+07:00"));
        transfer.setReason("Chuyển nhượng");
        when(ownershipHistoryRepository.findByVinOrderByTransferredAtDescCreatedAtDesc(VIN))
                .thenReturn(List.of(transfer));

        Appointment appointment = new Appointment();
        appointment.setId(UUID.randomUUID());
        appointment.setVin(VIN);
        appointment.setAppointmentCode("APT-2026-100");
        appointment.setServiceType("PERIODIC_MAINTENANCE");
        appointment.setStatus("ARRIVED");
        appointment.setAppointmentDate(LocalDateTime.of(2026, 12, 10, 8, 30));
        when(appointmentRepository.findByVin(VIN)).thenReturn(List.of(appointment));

        UUID receptionId = UUID.randomUUID();
        Reception reception = new Reception();
        reception.setId(receptionId);
        reception.setReceivedAt(LocalDateTime.of(2026, 12, 10, 8, 45));

        UUID jobCardId1 = UUID.randomUUID();
        JobCard jobCard1 = new JobCard();
        jobCard1.setId(jobCardId1);
        jobCard1.setJobCardNumber("JC-20261210-001");
        jobCard1.setReceptionId(receptionId);
        jobCard1.setVin(VIN);
        jobCard1.setServiceAdvisorId(ADVISOR_ID);
        jobCard1.setPrimaryBayId((short) 3);
        jobCard1.setServiceType("RECALL_SERVICE");
        jobCard1.setBillingMode("RECALL_ONLY");
        jobCard1.setStatus("COMPLETED");
        jobCard1.setCreatedAt(LocalDateTime.of(2026, 12, 10, 9, 0));
        jobCard1.setStartTime(LocalDateTime.of(2026, 12, 10, 9, 30));
        jobCard1.setPromisedAt(LocalDateTime.of(2026, 12, 10, 15, 0));
        jobCard1.setEndTime(LocalDateTime.of(2026, 12, 10, 14, 0));

        UUID jobCardId2 = UUID.randomUUID();
        JobCard jobCard2 = new JobCard();
        jobCard2.setId(jobCardId2);
        jobCard2.setJobCardNumber("JC-20261110-002");
        jobCard2.setVin(VIN);
        jobCard2.setServiceAdvisorId(ADVISOR_ID);
        jobCard2.setServiceType("GENERAL_REPAIR");
        jobCard2.setBillingMode("CUSTOMER_PAY");
        jobCard2.setStatus("COMPLETED");
        jobCard2.setCreatedAt(LocalDateTime.of(2026, 11, 10, 9, 0));
        jobCard2.setStartTime(LocalDateTime.of(2026, 11, 10, 10, 0));
        jobCard2.setEndTime(LocalDateTime.of(2026, 11, 10, 12, 0));
        when(jobCardRepository.findByVin(VIN)).thenReturn(List.of(jobCard1, jobCard2));

        ServiceQuotation quotation = new ServiceQuotation();
        quotation.setId(UUID.randomUUID());
        quotation.setJobCardId(jobCardId1);
        quotation.setQuotationVersion(1);
        quotation.setStatus("APPROVED");
        quotation.setGrandTotal(new BigDecimal("1250000.00"));
        when(serviceQuotationRepository.findByJobCardIdInAndStatusIn(anyCollection(), anyCollection()))
                .thenReturn(List.of(quotation));

        QcInspection qc = new QcInspection();
        qc.setId(UUID.randomUUID());
        qc.setJobCardId(jobCardId1);
        qc.setResult("PASSED");
        qc.setInspectedAt(LocalDateTime.of(2026, 12, 10, 13, 45));
        when(qcInspectionRepository.findByJobCardIdInOrderByInspectedAtAscIdAsc(anyCollection()))
                .thenReturn(List.of(qc));

        JobCardStatusHistory handoverHist = new JobCardStatusHistory();
        handoverHist.setJobCardId(jobCardId1);
        handoverHist.setStatus("COMPLETED");
        handoverHist.setChangedAt(LocalDateTime.of(2026, 12, 10, 14, 15));
        when(jobCardStatusHistoryRepository.findByJobCardIdInOrderByChangedAtAscIdAsc(anyList()))
                .thenReturn(List.of(handoverHist));

        JobTask task = new JobTask();
        task.setId(UUID.randomUUID());
        task.setJobCardId(jobCardId1);
        task.setBayId((short) 3);
        task.setTechnicianId(TECH_ID);
        task.setStatus("FINISHED");
        when(jobTaskRepository.findByJobCardIdIn(anyList())).thenReturn(List.of(task));
        when(receptionRepository.findAllById(anyCollection())).thenReturn(List.of(reception));

        ServiceBay bay = new ServiceBay();
        bay.setId((short) 3);
        bay.setBayNumber("BAY-03");
        when(serviceBayRepository.findAllById(anyCollection())).thenReturn(List.of(bay));

        WorkshopPersonnel advisor = new WorkshopPersonnel();
        advisor.setId(ADVISOR_ID);
        advisor.setFullName("Cố vấn A");
        WorkshopPersonnel tech = new WorkshopPersonnel();
        tech.setId(TECH_ID);
        tech.setFullName("Kỹ thuật viên A");
        when(workshopPersonnelRepository.findAllById(anyCollection())).thenReturn(List.of(advisor, tech));

        UUID campaignId = UUID.randomUUID();
        RecallCampaignVin recallVin = new RecallCampaignVin();
        recallVin.setId(UUID.randomUUID());
        recallVin.setCampaignId(campaignId);
        recallVin.setVin(VIN);
        recallVin.setInvited(true);
        recallVin.setResolved(true);
        recallVin.setCompletedAt(OffsetDateTime.parse("2026-12-10T14:30:00+07:00"));
        recallVin.setJobCardNumber("JC-20261210-001");
        when(recallCampaignVinRepository.findByVin(VIN)).thenReturn(List.of(recallVin));

        RecallCampaignEntity campaign = new RecallCampaignEntity();
        campaign.setId(campaignId);
        campaign.setCampaignCode("RC-2026-TAKATA-01");
        campaign.setTitle("Triệu hồi túi khí Takata");
        when(recallCampaignRepository.findAllById(anyCollection())).thenReturn(List.of(campaign));

        WarrantyClaim claim = new WarrantyClaim();
        claim.setId(501L);
        claim.setVin(VIN);
        claim.setJobCardId(jobCardId1);
        claim.setClaimType("RECALL");
        claim.setStatus("PAID");
        claim.setOemRef("OEM-RC-501");
        claim.setClaimedAmount(new BigDecimal("1800000.00"));
        claim.setApprovedAmount(new BigDecimal("1800000.00"));
        claim.setPaidAt(OffsetDateTime.parse("2026-12-15T16:00:00+07:00"));
        when(warrantyClaimRepository.findByVin(VIN)).thenReturn(List.of(claim));

        WarrantyReturnedPart returnedPart = new WarrantyReturnedPart();
        returnedPart.setId(UUID.randomUUID());
        returnedPart.setWarrantyClaimId(501L);
        returnedPart.setJobCardId(jobCardId1);
        returnedPart.setPartNumber("AIRBAG-MODULE-01");
        returnedPart.setPartName("Cụm túi khí Takata");
        returnedPart.setQuantity(1);
        returnedPart.setReturnStatus("SHIPPED_TO_OEM");
        returnedPart.setCreatedAt(OffsetDateTime.parse("2026-12-16T09:00:00+07:00"));
        returnedPart.setUpdatedAt(OffsetDateTime.parse("2026-12-18T11:00:00+07:00"));
        when(warrantyReturnedPartRepository.findByWarrantyClaimIdInOrderByCreatedAtDesc(anyCollection()))
                .thenReturn(List.of(returnedPart));
        when(warrantyReturnedPartRepository.findByJobCardIdInOrderByCreatedAtDesc(anyCollection()))
                .thenReturn(List.of(returnedPart));

        VehicleLifecycleDTO result = service.getLifecycle("  " + VIN.toLowerCase() + "  ", OWNER_ID);

        assertThat(result.generatedAt()).isEqualTo(OffsetDateTime.parse("2026-12-21T12:00:00+07:00"));
        assertThat(result.fromDate()).isNull();
        assertThat(result.toDate()).isNull();
        assertThat(result.vehicle().vin()).isEqualTo(VIN);
        assertThat(result.vehicle().warranty().eligible()).isTrue();
        assertThat(result.sortOrder()).isEqualTo("DESC");
        assertThat(result.totalEvents()).isEqualTo(9);

        VehicleLifecycleDTO.LifecycleEvent jcEvent = result.events().stream()
                .filter(e -> "JC-20261210-001".equals(e.referenceCode()))
                .findFirst().orElseThrow();
        assertThat(jcEvent.metadata().get("approvedQuotationTotal"))
                .isEqualTo(new BigDecimal("1250000.00"));
        assertThat(jcEvent.details())
                .containsEntry("receivedAt", OffsetDateTime.parse("2026-12-10T08:45:00+07:00"))
                .containsEntry("startTime", OffsetDateTime.parse("2026-12-10T09:30:00+07:00"))
                .containsEntry("promisedAt", OffsetDateTime.parse("2026-12-10T15:00:00+07:00"))
                .containsEntry("endTime", OffsetDateTime.parse("2026-12-10T14:00:00+07:00"))
                .containsEntry("qcInspectedAt", OffsetDateTime.parse("2026-12-10T13:45:00+07:00"))
                .containsEntry("qcResult", "PASSED")
                .containsEntry("handoverAt", OffsetDateTime.parse("2026-12-10T14:15:00+07:00"))
                .containsEntry("durationMinutes", 270L)
                .containsEntry("bay", "BAY-03")
                .containsEntry("bayName", "Khoang BAY-03")
                .containsEntry("serviceAdvisorName", "Cố vấn A")
                .containsEntry("technicianNames", List.of("Kỹ thuật viên A"));

        VehicleLifecycleDTO.LifecycleEvent pdaEvent = result.events().stream()
                .filter(e -> "PRE_DELIVERY_ACCESSORY".equals(e.eventType()))
                .findFirst().orElseThrow();
        assertThat(pdaEvent.details())
                .containsEntry("requestedAt", OffsetDateTime.parse("2026-01-07T08:00:00+07:00"))
                .containsEntry("estimatedStartAt", OffsetDateTime.parse("2026-01-08T09:00:00+07:00"))
                .containsEntry("estimatedCompletionAt", OffsetDateTime.parse("2026-01-09T17:00:00+07:00"))
                .containsEntry("partsEta", OffsetDateTime.parse("2026-01-09T11:00:00+07:00"))
                .containsEntry("shortageCount", 1);

        // Verify strictly 1 batch query per repository despite 2 JobCards (zero N+1)
        verify(qcInspectionRepository, times(1)).findByJobCardIdInOrderByInspectedAtAscIdAsc(anyCollection());
        verify(jobCardStatusHistoryRepository, times(1)).findByJobCardIdInOrderByChangedAtAscIdAsc(anyList());
        verify(jobTaskRepository, times(1)).findByJobCardIdIn(anyList());
        verify(serviceBayRepository, times(1)).findAllById(anyCollection());
        verify(workshopPersonnelRepository, times(1)).findAllById(anyCollection());
    }

    @Test
    void filtersEventsByDateAndDateTimeAndRejectsInvalidRange() {
        CustomerVehicle vehicle = sampleVehicle();
        when(customerVehicleRepository.findById(VIN)).thenReturn(Optional.of(vehicle));
        when(warrantyPolicySummaryService.forVehicle(vehicle)).thenReturn(null);
        when(deliverySyncRecordRepository.findByVinOrderByHandoverDateDesc(VIN)).thenReturn(List.of());
        when(preDeliveryRepository.findByVinOrderByCreatedAtDesc(VIN)).thenReturn(List.of());
        when(ownershipHistoryRepository.findByVinOrderByTransferredAtDescCreatedAtDesc(VIN)).thenReturn(List.of());
        when(jobCardRepository.findByVin(VIN)).thenReturn(List.of());
        when(recallCampaignVinRepository.findByVin(VIN)).thenReturn(List.of());
        when(warrantyClaimRepository.findByVin(VIN)).thenReturn(List.of());

        Appointment early = new Appointment();
        early.setId(UUID.randomUUID());
        early.setVin(VIN);
        early.setAppointmentCode("APT-EARLY");
        early.setServiceType("GENERAL_REPAIR");
        early.setStatus("ARRIVED");
        early.setAppointmentDate(LocalDateTime.of(2026, 12, 10, 8, 0));

        Appointment inside = new Appointment();
        inside.setId(UUID.randomUUID());
        inside.setVin(VIN);
        inside.setAppointmentCode("APT-INSIDE");
        inside.setServiceType("GENERAL_REPAIR");
        inside.setStatus("ARRIVED");
        inside.setAppointmentDate(LocalDateTime.of(2026, 12, 15, 14, 30));

        when(appointmentRepository.findByVin(VIN)).thenReturn(List.of(early, inside));

        VehicleLifecycleDTO filtered = service.getLifecycle(
                VIN, null, "2026-12-15T10:00:00+07:00", "2026-12-15T18:00:00+07:00");

        assertThat(filtered.totalEvents()).isEqualTo(1);
        assertThat(filtered.events().get(0).referenceCode()).isEqualTo("APT-INSIDE");
        assertThat(filtered.fromDate()).isEqualTo(OffsetDateTime.parse("2026-12-15T10:00:00+07:00"));
        assertThat(filtered.toDate()).isEqualTo(OffsetDateTime.parse("2026-12-15T18:00:00+07:00"));

        assertThatThrownBy(() -> service.getLifecycle(VIN, null, "2026-12-20", "2026-12-10"))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> {
                    BusinessException biz = (BusinessException) ex;
                    assertThat(biz.getStatus()).isEqualTo(HttpStatus.BAD_REQUEST);
                    assertThat(biz.getCode()).isEqualTo("INVALID_DATE_RANGE");
                });
    }

    @Test
    void rejectsCustomerViewingAnotherOwnersVinWith403() {
        when(customerVehicleRepository.findById(VIN)).thenReturn(Optional.of(sampleVehicle()));

        assertThatThrownBy(() -> service.getLifecycle(VIN, OTHER_CUSTOMER_ID))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> {
                    BusinessException biz = (BusinessException) ex;
                    assertThat(biz.getStatus()).isEqualTo(HttpStatus.FORBIDDEN);
                    assertThat(biz.getCode()).isEqualTo("VEHICLE_ACCESS_FORBIDDEN");
                });
    }

    @Test
    void returns404WhenVinDoesNotExist() {
        when(customerVehicleRepository.findById(VIN)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.getLifecycle(VIN, null))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> {
                    BusinessException biz = (BusinessException) ex;
                    assertThat(biz.getStatus()).isEqualTo(HttpStatus.NOT_FOUND);
                    assertThat(biz.getCode()).isEqualTo("VEHICLE_NOT_FOUND");
                });
    }

    @Test
    void emitsSyntheticDeliveryEventWhenSyncRecordsEmptyButDeliveredAtPresent() {
        CustomerVehicle vehicle = sampleVehicle();
        when(customerVehicleRepository.findById(VIN)).thenReturn(Optional.of(vehicle));
        when(warrantyPolicySummaryService.forVehicle(vehicle)).thenReturn(null);
        when(deliverySyncRecordRepository.findByVinOrderByHandoverDateDesc(VIN)).thenReturn(List.of());
        when(preDeliveryRepository.findByVinOrderByCreatedAtDesc(VIN)).thenReturn(List.of());
        when(ownershipHistoryRepository.findByVinOrderByTransferredAtDescCreatedAtDesc(VIN)).thenReturn(List.of());
        when(appointmentRepository.findByVin(VIN)).thenReturn(List.of());
        when(jobCardRepository.findByVin(VIN)).thenReturn(List.of());
        when(recallCampaignVinRepository.findByVin(VIN)).thenReturn(List.of());
        when(warrantyClaimRepository.findByVin(VIN)).thenReturn(List.of());

        VehicleLifecycleDTO result = service.getLifecycle(VIN, null);

        assertThat(result.totalEvents()).isEqualTo(1);
        assertThat(result.events().get(0).eventType()).isEqualTo("SALES_DELIVERY_SYNC");
        assertThat(result.events().get(0).status()).isEqualTo("DELIVERED");
    }

    private CustomerVehicle sampleVehicle() {
        CustomerVehicle vehicle = new CustomerVehicle();
        vehicle.setVin(VIN);
        vehicle.setBrand("Toyota");
        vehicle.setModel("Corolla Cross");
        vehicle.setVariant("1.8HEV");
        vehicle.setModelCode("COROLLA-CROSS");
        vehicle.setLicensePlate("60A-565.19");
        vehicle.setProductionYear((short) 2026);
        vehicle.setColor("Trắng ngọc trai");
        vehicle.setCurrentMileage(12_500);
        vehicle.setDeliveredAt(LocalDate.of(2026, 1, 10));
        vehicle.setCustomerId(OWNER_ID);
        vehicle.setCustomerName("Nguyễn Văn An");
        vehicle.setCustomerPhone("0901234567");
        return vehicle;
    }
}
