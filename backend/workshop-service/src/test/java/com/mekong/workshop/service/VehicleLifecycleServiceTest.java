package com.mekong.workshop.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.dto.VehicleLifecycleDTO;
import com.mekong.workshop.dto.WarrantyPolicyResponseDTO;
import com.mekong.workshop.entity.Appointment;
import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.PreDeliveryAccessoryRequest;
import com.mekong.workshop.entity.RecallCampaignEntity;
import com.mekong.workshop.entity.RecallCampaignVin;
import com.mekong.workshop.entity.ServiceQuotation;
import com.mekong.workshop.entity.VehicleOwnershipHistory;
import com.mekong.workshop.entity.WarrantyClaim;
import com.mekong.workshop.entity.WarrantyReturnedPart;
import com.mekong.workshop.entity.WorkshopDeliverySyncRecord;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.repository.AppointmentRepository;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.PreDeliveryAccessoryRequestRepository;
import com.mekong.workshop.repository.RecallCampaignRepository;
import com.mekong.workshop.repository.RecallCampaignVinRepository;
import com.mekong.workshop.repository.ServiceQuotationRepository;
import com.mekong.workshop.repository.VehicleOwnershipHistoryRepository;
import com.mekong.workshop.repository.WarrantyClaimRepository;
import com.mekong.workshop.repository.WarrantyReturnedPartRepository;
import com.mekong.workshop.repository.WorkshopDeliverySyncRecordRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class VehicleLifecycleServiceTest {

    private static final String VIN = "MR2KUAAG2N0056519";
    private static final UUID OWNER_ID = UUID.fromString("11111111-1111-4111-8111-111111111201");
    private static final UUID OTHER_CUSTOMER_ID = UUID.fromString("11111111-1111-4111-8111-111111111202");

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
                new ObjectMapper());
    }

    @Test
    void aggregatesAllEightLifecycleSourcesSortedDescending() {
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

        UUID jobCardId = UUID.randomUUID();
        JobCard jobCard = new JobCard();
        jobCard.setId(jobCardId);
        jobCard.setJobCardNumber("JC-20261210-001");
        jobCard.setVin(VIN);
        jobCard.setServiceType("RECALL_SERVICE");
        jobCard.setBillingMode("RECALL_ONLY");
        jobCard.setStatus("COMPLETED");
        jobCard.setCreatedAt(LocalDateTime.of(2026, 12, 10, 9, 0));
        jobCard.setEndTime(LocalDateTime.of(2026, 12, 10, 14, 0));
        when(jobCardRepository.findByVin(VIN)).thenReturn(List.of(jobCard));

        ServiceQuotation quotation = new ServiceQuotation();
        quotation.setId(UUID.randomUUID());
        quotation.setJobCardId(jobCardId);
        quotation.setQuotationVersion(1);
        quotation.setStatus("APPROVED");
        quotation.setGrandTotal(new BigDecimal("1250000.00"));
        when(serviceQuotationRepository.findByJobCardIdInAndStatus(anyList(), eq("APPROVED")))
                .thenReturn(List.of(quotation));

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
        claim.setJobCardId(jobCardId);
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
        returnedPart.setJobCardId(jobCardId);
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

        assertThat(result.vehicle().vin()).isEqualTo(VIN);
        assertThat(result.vehicle().warranty().eligible()).isTrue();
        assertThat(result.sortOrder()).isEqualTo("DESC");
        assertThat(result.totalEvents()).isEqualTo(8);
        assertThat(result.events())
                .extracting(VehicleLifecycleDTO.LifecycleEvent::eventType)
                .containsExactly(
                        "WARRANTY_RETURNED_PART",
                        "WARRANTY_CLAIM",
                        "RECALL_CAMPAIGN",
                        "JOB_CARD",
                        "APPOINTMENT",
                        "OWNERSHIP_TRANSFER",
                        "SALES_DELIVERY_SYNC",
                        "PRE_DELIVERY_ACCESSORY");
        assertThat(result.events().get(3).metadata().get("approvedQuotationTotal"))
                .isEqualTo(new BigDecimal("1250000.00"));
        assertThat(result.events().get(7).metadata().get("shortageCount")).isEqualTo(1);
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
