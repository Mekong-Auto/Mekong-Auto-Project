package com.mekong.workshop.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.dto.PartsBackorderCancelRequest;
import com.mekong.workshop.dto.PartsBackorderCancelResponse;
import com.mekong.workshop.dto.PartsBackorderHoldReleaseRequest;
import com.mekong.workshop.dto.PartsBackorderItemResponse;
import com.mekong.workshop.dto.PartsBackorderResponse;
import com.mekong.workshop.dto.PartsCatalogItemDTO;
import com.mekong.workshop.dto.PartsIssueRequest;
import com.mekong.workshop.dto.PartsJobCardItemResponse;
import com.mekong.workshop.dto.PartsReleaseRequest;
import com.mekong.workshop.dto.PartsReservationItemDTO;
import com.mekong.workshop.dto.PartsReservationRequest;
import com.mekong.workshop.dto.PolicyPartsRequest;
import com.mekong.workshop.dto.QuotationPart;
import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.entity.RecallCampaignEntity;
import com.mekong.workshop.entity.ServiceQuotation;
import com.mekong.workshop.entity.WarrantyClaim;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.repository.AppointmentRepository;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.repository.JobCardChangeLogRepository;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.JobCardStatusHistoryRepository;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.QcInspectionRepository;
import com.mekong.workshop.repository.RecallCampaignRepository;
import com.mekong.workshop.repository.RecallCampaignVinRepository;
import com.mekong.workshop.repository.ServiceOperationRepository;
import com.mekong.workshop.repository.ServiceQuotationRepository;
import com.mekong.workshop.repository.WarrantyClaimRepository;
import com.mekong.workshop.repository.WarrantyPolicyRepository;
import com.mekong.workshop.repository.WorkshopPersonnelRepository;
import com.mekong.workshop.util.QuotationLineEligibility;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class P0WarrantyRecallAndPartsFlowTest {

    private static final String VIN = "RL4BZ3CDX00000001";
    private static final String OEM_BASE_URL = "http://oem.test";

    private JobCardRepository jobCardRepository;
    private AppointmentRepository appointmentRepository;
    private CustomerVehicleRepository vehicleRepository;
    private JobCardStatusHistoryRepository statusHistoryRepository;
    private QcInspectionRepository qcInspectionRepository;
    private ServiceQuotationRepository quotationRepository;
    private JobTaskRepository jobTaskRepository;
    private PartsClient partsClient;
    private WarrantyClaimRepository warrantyClaimRepository;
    private WarrantyPolicyRepository warrantyPolicyRepository;
    private RecallCampaignRepository recallCampaignRepository;
    private RecallCampaignVinRepository recallCampaignVinRepository;
    private ServiceOperationRepository serviceOperationRepository;
    private JobCardChangeLogRepository changeLogRepository;
    private WorkshopPersonnelRepository personnelRepository;
    private IdentityCustomerClient identityCustomerClient;

    private JobCardService jobCardService;
    private WarrantyClaimService warrantyClaimService;
    private ServiceQuotationService quotationService;
    private MockRestServiceServer oemServer;

    @BeforeEach
    void setUp() {
        jobCardRepository = mock(JobCardRepository.class);
        appointmentRepository = mock(AppointmentRepository.class);
        vehicleRepository = mock(CustomerVehicleRepository.class);
        statusHistoryRepository = mock(JobCardStatusHistoryRepository.class);
        qcInspectionRepository = mock(QcInspectionRepository.class);
        quotationRepository = mock(ServiceQuotationRepository.class);
        jobTaskRepository = mock(JobTaskRepository.class);
        partsClient = mock(PartsClient.class);
        warrantyClaimRepository = mock(WarrantyClaimRepository.class);
        warrantyPolicyRepository = mock(WarrantyPolicyRepository.class);
        recallCampaignRepository = mock(RecallCampaignRepository.class);
        recallCampaignVinRepository = mock(RecallCampaignVinRepository.class);
        serviceOperationRepository = mock(ServiceOperationRepository.class);
        changeLogRepository = mock(JobCardChangeLogRepository.class);
        personnelRepository = mock(WorkshopPersonnelRepository.class);
        identityCustomerClient = mock(IdentityCustomerClient.class);

        ObjectMapper objectMapper = new ObjectMapper();
        jobCardService = new JobCardService(
                jobCardRepository, appointmentRepository, vehicleRepository,
                qcInspectionRepository, quotationRepository, statusHistoryRepository,
                partsClient, objectMapper, null);
        jobCardService.setWarrantyClaimRepository(warrantyClaimRepository);
        jobCardService.setWarrantyPolicyRepository(warrantyPolicyRepository);
        jobCardService.setRecallDependencies(recallCampaignRepository, recallCampaignVinRepository, jobTaskRepository);
        jobCardService.setChangeLogRepository(changeLogRepository);

        WarrantyPolicySummaryService policySummary =
                new WarrantyPolicySummaryService(vehicleRepository, warrantyPolicyRepository);
        warrantyClaimService = new WarrantyClaimService(
                warrantyClaimRepository, vehicleRepository, policySummary);
        warrantyClaimService.setJobCardClaimDependencies(
                jobCardRepository, jobTaskRepository, quotationRepository,
                serviceOperationRepository, recallCampaignRepository, partsClient, objectMapper);

        warrantyClaimService.setChangeLogRepository(changeLogRepository);

        RestClient.Builder builder = RestClient.builder().baseUrl(OEM_BASE_URL);
        oemServer = MockRestServiceServer.bindTo(builder).build();
        warrantyClaimService.setWorkshopOemRestClient(builder.build());

        quotationService = new ServiceQuotationService(
                quotationRepository, jobTaskRepository, jobCardRepository,
                objectMapper, partsClient, statusHistoryRepository,
                personnelRepository, identityCustomerClient);
    }

    @Test
    void approvedClaimCompletedAtHandoverCanStillBePaidAndClosedViaOem() {
        UUID jobCardId = UUID.randomUUID();
        long claimId = 501L;

        JobCard card = policyJobCard(jobCardId, "WARRANTY_CLAIM", "WARRANTY_ONLY", "PAYMENT_PENDING");
        card.setWarrantyClaimId(claimId);
        JobTask warrantyTask = policyTask(jobCardId, "WARRANTY", "REPAIR", new BigDecimal("1.50"));

        WarrantyClaim claim = new WarrantyClaim();
        claim.setId(claimId);
        claim.setVin(VIN);
        claim.setClaimType("WARRANTY");
        claim.setStatus("APPROVED");
        claim.setOemRef("CLM-OEM-501");

        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(jobCardRepository.save(card)).thenReturn(card);
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(warrantyTask));
        when(warrantyClaimRepository.findByIdForUpdate(claimId)).thenReturn(Optional.of(claim));
        when(warrantyClaimRepository.save(claim)).thenReturn(claim);

        // 1. Handover transitions claim APPROVED -> COMPLETED
        JobCard handedOver = jobCardService.handover(jobCardId, "service.advisor");
        assertEquals("COMPLETED", handedOver.getStatus());
        assertEquals("COMPLETED", claim.getStatus());

        // 2. Payout from OEM works on COMPLETED -> PAID
        oemServer.expect(requestTo(OEM_BASE_URL + "/api/v1/oem/warranty-claims/CLM-OEM-501/payout"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("""
                        {"claimId":"CLM-OEM-501","status":"PAID",
                         "payoutRef":"PAY-OEM-2026-8888","paidAt":"2026-12-19T12:30:00+07:00",
                         "message":"Paid after handover"}
                        """, MediaType.APPLICATION_JSON));

        WarrantyClaim paid = warrantyClaimService.payoutFromOem(claimId, auth("WARRANTY_SPECIALIST"));
        assertEquals("PAID", paid.getStatus());
        assertEquals(OffsetDateTime.parse("2026-12-19T12:30:00+07:00"), paid.getPaidAt());

        // 3. Close claim PAID -> CLOSED
        WarrantyClaim closed = warrantyClaimService.updateStatus(
                claimId, "CLOSED", "Đã đối soát đủ tiền hãng", auth("WARRANTY_SPECIALIST"));
        assertEquals("CLOSED", closed.getStatus());
        oemServer.verify();
    }

    @Test
    void handoverSucceedsWithoutDowngradingWhenWarrantyClaimIsAlreadyPaid() {
        UUID jobCardId = UUID.randomUUID();
        long claimId = 502L;

        JobCard card = policyJobCard(jobCardId, "WARRANTY_CLAIM", "WARRANTY_ONLY", "PAYMENT_PENDING");
        card.setWarrantyClaimId(claimId);
        JobTask warrantyTask = policyTask(jobCardId, "WARRANTY", "REPAIR", new BigDecimal("1.00"));

        WarrantyClaim claim = new WarrantyClaim();
        claim.setId(claimId);
        claim.setVin(VIN);
        claim.setStatus("PAID");

        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(jobCardRepository.save(card)).thenReturn(card);
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(warrantyTask));
        when(warrantyClaimRepository.findByIdForUpdate(claimId)).thenReturn(Optional.of(claim));

        JobCard handedOver = jobCardService.handover(jobCardId, "service.advisor");

        assertEquals("COMPLETED", handedOver.getStatus());
        assertEquals("PAID", claim.getStatus());
        verify(warrantyClaimRepository, never()).save(claim);
    }

    @Test
    void createRecallClaimFromJobCardBypassesWarrantyExpiryAndSumsLaborAndParts() {
        UUID jobCardId = UUID.randomUUID();
        UUID campaignId = UUID.randomUUID();

        // Vehicle warranty is EXPIRED and mileage EXCEEDED — Recall claim must still succeed!
        CustomerVehicle expiredVehicle = new CustomerVehicle();
        expiredVehicle.setVin(VIN);
        expiredVehicle.setCustomerName("Nguyễn Văn An");
        expiredVehicle.setCurrentMileage(160000);
        expiredVehicle.setWarrantyEndDate(LocalDate.now().minusYears(1));
        expiredVehicle.setWarrantyKmLimit(100000);

        JobCard card = policyJobCard(jobCardId, "RECALL_SERVICE", "RECALL_ONLY", "COMPLETED");
        card.setRecallCampaignId(campaignId);
        JobTask recallTask = policyTask(jobCardId, "RECALL", "RECALL", new BigDecimal("1.50"));

        RecallCampaignEntity campaign = new RecallCampaignEntity();
        campaign.setId(campaignId);
        campaign.setCampaignCode("RC-2026-TAKATA-01");
        campaign.setTitle("Thay cụm bơm khí túi khí người lái");
        campaign.setRequiredPartCode("AIRBAG-MODULE-01");

        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(vehicleRepository.findById(VIN)).thenReturn(Optional.of(expiredVehicle));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(recallTask));
        when(warrantyClaimRepository.findFirstByJobCardIdAndClaimTypeIgnoreCaseOrderByIdDesc(jobCardId, "RECALL"))
                .thenReturn(Optional.empty());
        when(quotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of());
        when(recallCampaignRepository.findById(campaignId)).thenReturn(Optional.of(campaign));
        when(partsClient.getJobCardParts(jobCardId)).thenReturn(List.of(
                new PartsJobCardItemResponse(UUID.randomUUID(), jobCardId, UUID.randomUUID(),
                        "AIRBAG-MODULE-01", "Cụm bơm khí túi khí", 1, 1, "ISSUED")));
        when(partsClient.getPartCatalogItem("AIRBAG-MODULE-01")).thenReturn(
                new PartsCatalogItemDTO(UUID.randomUUID(), "AIRBAG-MODULE-01", "Cụm bơm khí túi khí",
                        new BigDecimal("2500000.00"), "ACTIVE"));
        when(warrantyClaimRepository.save(any(WarrantyClaim.class))).thenAnswer(inv -> {
            WarrantyClaim saved = inv.getArgument(0);
            saved.setId(701L);
            return saved;
        });

        WarrantyClaim created = warrantyClaimService.createFromJobCard(
                jobCardId, null, auth("WARRANTY_SPECIALIST"));

        assertEquals("RECALL", created.getClaimType());
        assertEquals(jobCardId, created.getJobCardId());
        assertEquals(new BigDecimal("525000.00"), created.getLaborAmount());
        assertEquals(new BigDecimal("2500000.00"), created.getPartsAmount());
        assertEquals(new BigDecimal("3025000.00"), created.getClaimedAmount());
        assertEquals("SUBMITTED", created.getStatus());

        // Submitting to OEM without body defaults claimedAmount to the calculated 3,025,000.00
        when(warrantyClaimRepository.findByIdForUpdate(701L)).thenReturn(Optional.of(created));
        oemServer.expect(requestTo(OEM_BASE_URL + "/api/v1/oem/warranty-claims"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(content().json("""
                        {"vin":"RL4BZ3CDX00000001","claimedAmount":3025000.00}
                        """))
                .andRespond(withSuccess("""
                        {"claimId":"CLM-RC-701","status":"APPROVED",
                         "approvedAmount":3025000.00,"message":"Approved recall claim"}
                        """, MediaType.APPLICATION_JSON));

        WarrantyClaim submitted = warrantyClaimService.submitToOem(701L, null, auth("WARRANTY_SPECIALIST"));
        assertEquals("APPROVED", submitted.getStatus());
        assertEquals(new BigDecimal("3025000.00"), submitted.getApprovedAmount());
        oemServer.verify();
    }

    @Test
    void customerCannotCreateRecallClaimDirectly() {
        WarrantyClaim claim = new WarrantyClaim();
        claim.setVin(VIN);
        claim.setClaimType("RECALL");
        claim.setIssueDescription("Triệu hồi");

        BusinessException ex = assertThrows(BusinessException.class,
                () -> warrantyClaimService.create(claim, UUID.randomUUID()));

        assertEquals(HttpStatus.FORBIDDEN, ex.getStatus());
        assertEquals("RECALL_CLAIM_STAFF_ONLY", ex.getCode());
    }

    @Test
    void quotationApproveReservesRecallAndWarrantyPartsWhileExcludingThemFromCustomerTotals() {
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        UUID recallTaskId = UUID.randomUUID();
        UUID customerTaskId = UUID.randomUUID();

        JobCard card = policyJobCard(jobCardId, "GENERAL_REPAIR", "MIXED", "QUOTED");
        card.setCustomerId(UUID.randomUUID());

        JobTask recallTask = policyTask(jobCardId, "RECALL", "RECALL", new BigDecimal("1.50"));
        recallTask.setId(recallTaskId);

        JobTask customerTask = new JobTask();
        customerTask.setId(customerTaskId);
        customerTask.setJobCardId(jobCardId);
        customerTask.setTaskType("REPAIR");
        customerTask.setBillingParty("CUSTOMER");
        customerTask.setApprovalStatus("PENDING_APPROVAL");
        customerTask.setStatus("PENDING");
        customerTask.setStandardLaborHours(new BigDecimal("1.00"));
        customerTask.setHourlyRate(new BigDecimal("350000.00"));

        QuotationPart recallPart = new QuotationPart();
        recallPart.setPartNumber("AIRBAG-MODULE-01");
        recallPart.setPartName("Túi khí");
        recallPart.setQuantity(1);
        recallPart.setUnitPrice(new BigDecimal("2500000.00"));
        recallPart.setTaskId(recallTaskId);
        QuotationPart customerPart = new QuotationPart();
        customerPart.setPartNumber("PT-000100");
        customerPart.setPartName("Lọc gió");
        customerPart.setQuantity(1);
        customerPart.setUnitPrice(new BigDecimal("120000.00"));
        customerPart.setTaskId(customerTaskId);

        // Verify eligibility split directly (customerTask is still PENDING_APPROVAL, recallTask is policy)
        assertEquals(0, QuotationLineEligibility.eligibleParts(
                List.of(recallPart, customerPart), List.of(recallTask, customerTask)).size());
        assertEquals(1, QuotationLineEligibility.reservableParts(
                List.of(recallPart, customerPart), List.of(recallTask, customerTask)).size());

        ServiceQuotation quotation = new ServiceQuotation();
        quotation.setId(quotationId);
        quotation.setJobCardId(jobCardId);
        quotation.setQuotationVersion(1);
        quotation.setStatus("SENT_TO_CUSTOMER");
        quotation.setTaxRate(new BigDecimal("0.10"));
        quotation.setTotalLaborCost(new BigDecimal("350000.00"));
        quotation.setTotalPartsCost(new BigDecimal("120000.00"));
        quotation.setPartsItems("""
                [{"partNumber":"AIRBAG-MODULE-01","partName":"Túi khí","quantity":1,"unitPrice":2500000.00,"taskId":"%s"},
                 {"partNumber":"PT-000100","partName":"Lọc gió","quantity":1,"unitPrice":120000.00,"taskId":"%s"}]
                """.formatted(recallTaskId, customerTaskId));

        when(quotationRepository.findById(quotationId)).thenReturn(Optional.of(quotation));
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(jobCardRepository.findById(jobCardId)).thenReturn(Optional.of(card));
        when(quotationRepository.findByIdForUpdate(quotationId)).thenReturn(Optional.of(quotation));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(recallTask, customerTask));
        when(quotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of(quotation));
        when(quotationRepository.saveAndFlush(quotation)).thenReturn(quotation);
        when(identityCustomerClient.hasPortalAccount(eq(card.getCustomerId()), any())).thenReturn(false);

        UUID advisorId = UUID.randomUUID();
        var advisorAuth = new UsernamePasswordAuthenticationToken(advisorId.toString(), "password",
                List.of(new SimpleGrantedAuthority("ROLE_SERVICE_ADVISOR")));

        ServiceQuotation approved = quotationService.approveAsActor(quotationId, advisorAuth, null);

        // Customer pays ONLY customer part (120,000), NOT recall part (2,500,000)
        assertEquals(new BigDecimal("120000.00"), approved.getTotalPartsCost());
        assertEquals(new BigDecimal("350000.00"), approved.getTotalLaborCost());

        // Warehouse reserves BOTH recall part AND customer part
        ArgumentCaptor<PartsReservationRequest> reserveCaptor = ArgumentCaptor.forClass(PartsReservationRequest.class);
        verify(partsClient).reserveParts(eq(jobCardId), reserveCaptor.capture());
        assertEquals(2, reserveCaptor.getValue().items().size());
        assertEquals("AIRBAG-MODULE-01", reserveCaptor.getValue().items().get(0).partNumber());
        assertEquals("PT-000100", reserveCaptor.getValue().items().get(1).partNumber());
    }

    @Test
    void policyOnlyRecallJobCardCanReserveAndIssueRequiredPartDirectly() {
        UUID jobCardId = UUID.randomUUID();
        UUID campaignId = UUID.randomUUID();

        JobCard card = policyJobCard(jobCardId, "RECALL_SERVICE", "RECALL_ONLY", "INTAKE");
        card.setRecallCampaignId(campaignId);
        RecallCampaignEntity campaign = new RecallCampaignEntity();
        campaign.setId(campaignId);
        campaign.setRequiredPartCode("AIRBAG-MODULE-01");

        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(recallCampaignRepository.findById(campaignId)).thenReturn(Optional.of(campaign));
        when(partsClient.getPartCatalogItem("AIRBAG-MODULE-01")).thenReturn(
                new PartsCatalogItemDTO(UUID.randomUUID(), "AIRBAG-MODULE-01", "Cụm túi khí",
                        new BigDecimal("2500000.00"), "ACTIVE"));

        jobCardService.reservePolicyParts(jobCardId, null, "service.advisor");
        jobCardService.issuePolicyParts(jobCardId, new PolicyPartsRequest(
                List.of(new PartsReservationItemDTO("AIRBAG-MODULE-01", 1)), "Xuất phụ tùng triệu hồi"),
                "foreman.qc");

        ArgumentCaptor<PartsReservationRequest> reserveCaptor = ArgumentCaptor.forClass(PartsReservationRequest.class);
        verify(partsClient).reserveParts(eq(jobCardId), reserveCaptor.capture());
        assertEquals(1, reserveCaptor.getValue().items().size());
        assertEquals("AIRBAG-MODULE-01", reserveCaptor.getValue().items().get(0).partNumber());

        ArgumentCaptor<PartsIssueRequest> issueCaptor = ArgumentCaptor.forClass(PartsIssueRequest.class);
        verify(partsClient).issueParts(eq(jobCardId), issueCaptor.capture());
        assertEquals(1, issueCaptor.getValue().items().size());
        assertEquals("AIRBAG-MODULE-01", issueCaptor.getValue().items().get(0).partNumber());
    }

    @Test
    void cancelJobCardCancelsOpenBackordersReleasesReceivedHoldsAndReleasesPolicyParts() {
        UUID jobCardId = UUID.randomUUID();
        UUID factoryPoId = UUID.randomUUID();
        UUID receivedPoId = UUID.randomUUID();
        UUID partId1 = UUID.randomUUID();
        UUID partId2 = UUID.randomUUID();

        JobCard card = policyJobCard(jobCardId, "RECALL_SERVICE", "RECALL_ONLY", "IN_PROGRESS");

        PartsBackorderResponse factoryBackorder = new PartsBackorderResponse(
                factoryPoId, "PO-2026-0001", "ORDERED_FACTORY", LocalDate.now().plusDays(5),
                UUID.randomUUID(), OffsetDateTime.now(), jobCardId, 1, 1, 0,
                List.of(new PartsBackorderItemResponse(1, partId1, "AIRBAG-MODULE-01", "Túi khí",
                        1, 0, 1, jobCardId, null)));
        PartsBackorderResponse receivedBackorder = new PartsBackorderResponse(
                receivedPoId, "PO-2026-0002", "RECEIVED", LocalDate.now(),
                UUID.randomUUID(), OffsetDateTime.now(), jobCardId, 2, 2, 2,
                List.of(
                        new PartsBackorderItemResponse(2, partId1, "PT-000001", "Lọc dầu", 1, 1, 0, jobCardId, null),
                        new PartsBackorderItemResponse(3, partId2, "PT-000002", "Lọc gió", 1, 1, 0, jobCardId, null)));

        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(jobTaskRepository.findByJobCardIdForUpdate(jobCardId)).thenReturn(List.of());
        when(quotationRepository.findByJobCardIdForUpdate(jobCardId)).thenReturn(List.of());
        when(partsClient.getJobCardParts(jobCardId)).thenReturn(List.of(
                new PartsJobCardItemResponse(UUID.randomUUID(), jobCardId, partId1,
                        "AIRBAG-MODULE-01", "Túi khí", 1, 0, "RESERVED")));
        when(partsClient.getBackorders(jobCardId)).thenReturn(List.of(factoryBackorder, receivedBackorder));
        when(partsClient.cancelBackorder(eq(factoryPoId), any(PartsBackorderCancelRequest.class)))
                .thenReturn(new PartsBackorderCancelResponse(
                        factoryPoId, "PO-2026-0001", "CANCELLED", LocalDate.now(),
                        UUID.randomUUID(), LocalDateTime.now(), LocalDateTime.now(), "Khách hủy",
                        jobCardId, 1, 1, 0, List.of()));
        when(jobCardRepository.save(card)).thenReturn(card);

        JobCard cancelled = jobCardService.cancel(jobCardId, "Khách hủy lịch", "service.advisor");

        assertEquals("CANCELLED", cancelled.getStatus());
        verify(partsClient).releaseParts(eq(jobCardId), any(PartsReleaseRequest.class));
        verify(partsClient).cancelBackorder(eq(factoryPoId), any(PartsBackorderCancelRequest.class));
        verify(partsClient, times(2)).releaseBackorderHolds(eq(jobCardId), any(PartsBackorderHoldReleaseRequest.class));
        verify(jobCardRepository).save(card);
    }

    @Test
    void cancelJobCardFailsClosedWhenBackorderIsInTransit() {
        UUID jobCardId = UUID.randomUUID();
        UUID inTransitPoId = UUID.randomUUID();
        JobCard card = policyJobCard(jobCardId, "GENERAL_REPAIR", "CUSTOMER_PAY", "IN_PROGRESS");

        PartsBackorderResponse inTransitBackorder = new PartsBackorderResponse(
                inTransitPoId, "PO-2026-0003", "IN_TRANSIT", LocalDate.now().plusDays(2),
                UUID.randomUUID(), OffsetDateTime.now(), jobCardId, 1, 1, 0, List.of());

        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(jobTaskRepository.findByJobCardIdForUpdate(jobCardId)).thenReturn(List.of());
        when(quotationRepository.findByJobCardIdForUpdate(jobCardId)).thenReturn(List.of());
        when(partsClient.getBackorders(jobCardId)).thenReturn(List.of(inTransitBackorder));

        BusinessException ex = assertThrows(BusinessException.class,
                () -> jobCardService.cancel(jobCardId, "Hủy phiếu", "service.advisor"));

        assertEquals(HttpStatus.CONFLICT, ex.getStatus());
        assertEquals("BACKORDER_IN_TRANSIT", ex.getCode());
        verify(jobCardRepository, never()).save(card);
    }

    @Test
    void createClaimFromMixedJobCardExcludesReturnedReleasedCustomerAndOtherClaimParts() {
        UUID jobCardId = UUID.randomUUID();
        UUID campaignId = UUID.randomUUID();
        UUID recallTaskId = UUID.randomUUID();
        UUID warrantyTaskId = UUID.randomUUID();
        UUID customerTaskId = UUID.randomUUID();
        UUID policyQuotationId = UUID.nameUUIDFromBytes(("policy-parts:" + jobCardId)
                .getBytes(java.nio.charset.StandardCharsets.UTF_8));

        CustomerVehicle vehicle = new CustomerVehicle();
        vehicle.setVin(VIN);
        vehicle.setCustomerName("Nguyễn Văn An");
        vehicle.setCurrentMileage(20000);
        vehicle.setWarrantyEndDate(LocalDate.now().plusYears(1));
        vehicle.setWarrantyKmLimit(100000);

        JobCard card = policyJobCard(jobCardId, "GENERAL_REPAIR", "MIXED", "COMPLETED");
        card.setRecallCampaignId(campaignId);
        card.setWarrantyClaimId(800L);

        JobTask recallTask = policyTask(jobCardId, "RECALL", "RECALL", new BigDecimal("1.00"));
        recallTask.setId(recallTaskId);
        JobTask warrantyTask = policyTask(jobCardId, "WARRANTY", "REPAIR", new BigDecimal("2.00"));
        warrantyTask.setId(warrantyTaskId);
        JobTask customerTask = new JobTask();
        customerTask.setId(customerTaskId);
        customerTask.setJobCardId(jobCardId);
        customerTask.setBillingParty("CUSTOMER");
        customerTask.setTaskType("REPAIR");
        customerTask.setStatus("FINISHED");
        customerTask.setApprovalStatus("APPROVED");

        RecallCampaignEntity campaign = new RecallCampaignEntity();
        campaign.setId(campaignId);
        campaign.setCampaignCode("RC-2026-TAKATA-01");
        campaign.setTitle("Thay túi khí");
        campaign.setRequiredPartCode("AIRBAG-MODULE-01");

        ServiceQuotation customerQuote = new ServiceQuotation();
        customerQuote.setId(UUID.randomUUID());
        customerQuote.setJobCardId(jobCardId);
        customerQuote.setQuotationVersion(1);
        customerQuote.setStatus("APPROVED");
        customerQuote.setPartsItems("""
                [{"partNumber":"PT-CUST-01","partName":"Lọc dầu","quantity":1,"unitPrice":150000.00,"taskId":"%s"}]
                """.formatted(customerTaskId));

        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(vehicleRepository.findById(VIN)).thenReturn(Optional.of(vehicle));
        when(jobTaskRepository.findByJobCardId(jobCardId))
                .thenReturn(List.of(recallTask, warrantyTask, customerTask));
        when(quotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of(customerQuote));
        when(recallCampaignRepository.findById(campaignId)).thenReturn(Optional.of(campaign));
        when(warrantyClaimRepository.findFirstByJobCardIdAndClaimTypeIgnoreCaseOrderByIdDesc(eq(jobCardId), any()))
                .thenReturn(Optional.empty());
        // Scoped policy reservation contains recall part + warranty part + returned/released parts; fallback also has customer part
        when(partsClient.getJobCardParts(jobCardId, policyQuotationId, 1)).thenReturn(List.of());
        when(partsClient.getJobCardParts(jobCardId)).thenReturn(List.of(
                new PartsJobCardItemResponse(UUID.randomUUID(), jobCardId, UUID.randomUUID(),
                        "AIRBAG-MODULE-01", "Túi khí", 1, 1, "ISSUED"),
                new PartsJobCardItemResponse(UUID.randomUUID(), jobCardId, UUID.randomUUID(),
                        "ALT-WARR-01", "Máy phát bảo hành", 1, 1, "ISSUED"),
                new PartsJobCardItemResponse(UUID.randomUUID(), jobCardId, UUID.randomUUID(),
                        "PT-CUST-01", "Lọc dầu khách trả", 1, 1, "ISSUED"),
                new PartsJobCardItemResponse(UUID.randomUUID(), jobCardId, UUID.randomUUID(),
                        "PT-RET-01", "Phụ tùng đã trả kho", 1, 1, "RETURNED"),
                new PartsJobCardItemResponse(UUID.randomUUID(), jobCardId, UUID.randomUUID(),
                        "PT-REL-01", "Phụ tùng đã nhả", 1, 0, "RELEASED")));
        when(partsClient.getPartCatalogItem("AIRBAG-MODULE-01")).thenReturn(
                new PartsCatalogItemDTO(UUID.randomUUID(), "AIRBAG-MODULE-01", "Túi khí",
                        new BigDecimal("2500000.00"), "ACTIVE"));
        when(partsClient.getPartCatalogItem("ALT-WARR-01")).thenReturn(
                new PartsCatalogItemDTO(UUID.randomUUID(), "ALT-WARR-01", "Máy phát bảo hành",
                        new BigDecimal("4200000.00"), "ACTIVE"));
        when(warrantyClaimRepository.save(any(WarrantyClaim.class))).thenAnswer(inv -> inv.getArgument(0));

        WarrantyClaim recallClaim = warrantyClaimService.createFromJobCard(
                jobCardId, new com.mekong.workshop.dto.WarrantyClaimFromJobCardRequest("RECALL", null, null, null),
                auth("WARRANTY_SPECIALIST"));
        assertEquals(new BigDecimal("2500000.00"), recallClaim.getPartsAmount());

        WarrantyClaim warrantyClaim = warrantyClaimService.createFromJobCard(
                jobCardId, new com.mekong.workshop.dto.WarrantyClaimFromJobCardRequest("WARRANTY", null, null, null),
                auth("WARRANTY_SPECIALIST"));
        assertEquals(new BigDecimal("4200000.00"), warrantyClaim.getPartsAmount());
    }

    @Test
    void createClaimFromJobCardPropagatesPartsForbiddenInsteadOfSilentlyZeroingPartsAmount() {
        UUID jobCardId = UUID.randomUUID();
        CustomerVehicle vehicle = new CustomerVehicle();
        vehicle.setVin(VIN);
        vehicle.setCurrentMileage(10000);
        vehicle.setWarrantyEndDate(LocalDate.now().plusYears(1));
        vehicle.setWarrantyKmLimit(100000);

        JobCard card = policyJobCard(jobCardId, "WARRANTY_CLAIM", "WARRANTY_ONLY", "COMPLETED");
        JobTask warrantyTask = policyTask(jobCardId, "WARRANTY", "REPAIR", new BigDecimal("1.00"));
        UUID policyQuotationId = UUID.nameUUIDFromBytes(("policy-parts:" + jobCardId)
                .getBytes(java.nio.charset.StandardCharsets.UTF_8));

        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(vehicleRepository.findById(VIN)).thenReturn(Optional.of(vehicle));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(warrantyTask));
        when(warrantyClaimRepository.findFirstByJobCardIdAndClaimTypeIgnoreCaseOrderByIdDesc(jobCardId, "WARRANTY"))
                .thenReturn(Optional.empty());
        when(quotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of());
        when(partsClient.getJobCardParts(jobCardId, policyQuotationId, 1))
                .thenThrow(new org.springframework.web.server.ResponseStatusException(
                        HttpStatus.FORBIDDEN, "Forbidden by Parts"));

        BusinessException ex = assertThrows(BusinessException.class,
                () -> warrantyClaimService.createFromJobCard(jobCardId, null, auth("WARRANTY_SPECIALIST")));

        assertEquals(HttpStatus.FORBIDDEN, ex.getStatus());
        assertEquals("PARTS_ACCESS_DENIED", ex.getCode());
        verify(warrantyClaimRepository, never()).save(any());
    }

    @Test
    void mixedJobCardStartIssuesBothQuotationAndPolicyPartsAndCancelReleasesBothAndUnlinksWarrantyClaim() {
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        UUID customerTaskId = UUID.randomUUID();
        UUID policyQuotationId = UUID.nameUUIDFromBytes(("policy-parts:" + jobCardId)
                .getBytes(java.nio.charset.StandardCharsets.UTF_8));
        long claimId = 909L;

        JobCard card = policyJobCard(jobCardId, "GENERAL_REPAIR", "MIXED", "CUSTOMER_APPROVED");
        card.setWarrantyClaimId(claimId);
        card.setLeadTechnicianId(UUID.randomUUID());
        card.setPrimaryBayId((short) 2);

        JobTask customerTask = new JobTask();
        customerTask.setId(customerTaskId);
        customerTask.setJobCardId(jobCardId);
        customerTask.setBillingParty("CUSTOMER");
        customerTask.setTaskType("REPAIR");
        customerTask.setApprovalStatus("APPROVED");
        customerTask.setStatus("DISPATCHED");
        JobTask warrantyTask = policyTask(jobCardId, "WARRANTY", "REPAIR", new BigDecimal("1.00"));
        warrantyTask.setStatus("DISPATCHED");

        ServiceQuotation quotation = new ServiceQuotation();
        quotation.setId(quotationId);
        quotation.setJobCardId(jobCardId);
        quotation.setQuotationVersion(1);
        quotation.setStatus("APPROVED");
        quotation.setCurrent(true);
        quotation.setPartsReservedAt(LocalDateTime.now());
        quotation.setPartsItems("""
                [{"partNumber":"PT-CUST-01","partName":"Lọc dầu","quantity":1,"unitPrice":150000.00,"taskId":"%s"}]
                """.formatted(customerTaskId));

        WarrantyClaim linkedClaim = new WarrantyClaim();
        linkedClaim.setId(claimId);
        linkedClaim.setJobCardId(jobCardId);
        linkedClaim.setStatus("APPROVED");

        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(jobCardRepository.save(card)).thenReturn(card);
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(customerTask, warrantyTask));
        when(jobTaskRepository.findByJobCardIdForUpdate(jobCardId)).thenReturn(List.of(customerTask, warrantyTask));
        when(quotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of(quotation));
        when(quotationRepository.findByJobCardIdForUpdate(jobCardId)).thenReturn(List.of(quotation));
        when(partsClient.getBackorders(jobCardId)).thenReturn(List.of());
        when(partsClient.getJobCardParts(jobCardId, policyQuotationId, 1)).thenReturn(List.of(
                new PartsJobCardItemResponse(UUID.randomUUID(), jobCardId, policyQuotationId, 1,
                        UUID.randomUUID(), "ALT-WARR-01", "Máy phát", 1, 0, "RESERVED")));
        when(warrantyClaimRepository.findByIdForUpdate(claimId)).thenReturn(Optional.of(linkedClaim));

        // 1. Start work -> issues BOTH customer quotation parts AND policy parts independently
        jobCardService.updateStatus(jobCardId, "IN_PROGRESS", "foreman.qc");
        ArgumentCaptor<PartsIssueRequest> issueCaptor = ArgumentCaptor.forClass(PartsIssueRequest.class);
        verify(partsClient, times(2)).issueParts(eq(jobCardId), issueCaptor.capture());
        assertEquals(quotationId, issueCaptor.getAllValues().get(0).quotationId());
        assertEquals(policyQuotationId, issueCaptor.getAllValues().get(1).quotationId());

        // 2. Cancel MIXED job card -> releases BOTH customer quotation AND policy parts AND unlinks WarrantyClaim
        jobCardService.cancel(jobCardId, "Hủy phiếu MIXED", "service.advisor");
        ArgumentCaptor<PartsReleaseRequest> releaseCaptor = ArgumentCaptor.forClass(PartsReleaseRequest.class);
        verify(partsClient, times(2)).releaseParts(eq(jobCardId), releaseCaptor.capture());
        assertEquals(quotationId, releaseCaptor.getAllValues().get(0).quotationId());
        assertEquals(policyQuotationId, releaseCaptor.getAllValues().get(1).quotationId());
        assertEquals(null, linkedClaim.getJobCardId());
        verify(warrantyClaimRepository).save(linkedClaim);
    }

    @Test
    void createClaimFromJobCardHonorsPersistedWarrantyOverrideAfterTransientFlagIsLost() {
        UUID jobCardId = UUID.randomUUID();
        CustomerVehicle vehicle = new CustomerVehicle();
        vehicle.setVin(VIN);
        vehicle.setCurrentMileage(10000);
        vehicle.setWarrantyEndDate(LocalDate.now().minusDays(30));
        vehicle.setWarrantyKmLimit(100000);

        JobCard card = policyJobCard(jobCardId, "WARRANTY_CLAIM", "WARRANTY_ONLY", "QC_PASSED");
        JobTask warrantyTask = policyTask(jobCardId, "WARRANTY", "REPAIR", new BigDecimal("1.00"));

        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(vehicleRepository.findById(VIN)).thenReturn(Optional.of(vehicle));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(warrantyTask));
        when(warrantyClaimRepository.findFirstByJobCardIdAndClaimTypeIgnoreCaseOrderByIdDesc(jobCardId, "WARRANTY"))
                .thenReturn(Optional.empty());
        when(quotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of());
        when(warrantyClaimRepository.save(any(WarrantyClaim.class))).thenAnswer(inv -> inv.getArgument(0));

        // Transient flag is null (lost after reload) and no persisted override -> expired warranty is rejected.
        when(changeLogRepository.existsByJobCardIdAndActionType(jobCardId, "WARRANTY_POLICY_OVERRIDE"))
                .thenReturn(false);
        BusinessException expired = assertThrows(BusinessException.class,
                () -> warrantyClaimService.createFromJobCard(jobCardId, null, auth("WARRANTY_SPECIALIST")));
        assertEquals(HttpStatus.UNPROCESSABLE_ENTITY, expired.getStatus());
        verify(warrantyClaimRepository, never()).save(any());

        // Persisted WARRANTY_POLICY_OVERRIDE change log -> claim may be created beyond warranty period.
        when(changeLogRepository.existsByJobCardIdAndActionType(jobCardId, "WARRANTY_POLICY_OVERRIDE"))
                .thenReturn(true);
        WarrantyClaim claim = warrantyClaimService.createFromJobCard(
                jobCardId, null, auth("WARRANTY_SPECIALIST"));

        assertEquals("WARRANTY", claim.getClaimType());
        assertEquals("SUBMITTED", claim.getStatus());
        verify(warrantyClaimRepository).save(any(WarrantyClaim.class));
    }

    private JobCard policyJobCard(UUID id, String serviceType, String billingMode, String status) {
        JobCard card = new JobCard();
        card.setId(id);
        card.setJobCardNumber("JC-P0-TEST");
        card.setVin(VIN);
        card.setCustomerId(UUID.randomUUID());
        card.setServiceType(serviceType);
        card.setBillingMode(billingMode);
        card.setStatus(status);
        return card;
    }

    private JobTask policyTask(UUID jobCardId, String billingParty, String taskType, BigDecimal hours) {
        JobTask task = new JobTask();
        task.setId(UUID.randomUUID());
        task.setJobCardId(jobCardId);
        task.setTaskName("Hạng mục chính sách " + billingParty);
        task.setTaskType(taskType);
        task.setBillingParty(billingParty);
        task.setApprovalStatus("NOT_REQUIRED");
        task.setStatus("FINISHED");
        task.setStandardLaborHours(hours);
        task.setHourlyRate(BigDecimal.ZERO);
        return task;
    }

    private UsernamePasswordAuthenticationToken auth(String role) {
        return new UsernamePasswordAuthenticationToken("staff.user", "password",
                List.of(new SimpleGrantedAuthority("ROLE_" + role)));
    }
}
