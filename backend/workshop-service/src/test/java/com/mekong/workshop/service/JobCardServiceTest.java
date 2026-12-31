package com.mekong.workshop.service;

import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.JobCardChangeLog;
import com.mekong.workshop.entity.JobCardIntakePhoto;
import com.mekong.workshop.entity.Appointment;
import com.mekong.workshop.entity.WorkshopPersonnel;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.entity.QcInspection;
import com.mekong.workshop.entity.JobCardStatusHistory;
import com.mekong.workshop.entity.ServiceQuotation;
import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.entity.ServiceBay;
import com.mekong.workshop.entity.Reception;
import com.mekong.workshop.entity.ReceptionIntakePhoto;
import com.mekong.workshop.entity.ServiceRequestItem;
import com.mekong.workshop.entity.RecallCampaignEntity;
import com.mekong.workshop.entity.RecallCampaignVin;
import com.mekong.workshop.entity.MaintenancePackage;
import com.mekong.workshop.entity.MaintenancePackageOperation;
import com.mekong.workshop.entity.ServiceOperation;
import com.mekong.workshop.entity.WarrantyClaim;
import com.mekong.workshop.entity.InspectionReport;
import com.mekong.workshop.entity.InspectionReportItem;
import com.mekong.workshop.entity.InspectionGroup;
import com.mekong.workshop.dto.InvoiceDTO;
import com.mekong.workshop.dto.InspectionPackageQuoteResponse;
import com.mekong.workshop.dto.InspectionSelectionRequest;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.dto.PartsBackorderCancelRequest;
import com.mekong.workshop.dto.PartsBackorderCancelResponse;
import com.mekong.workshop.dto.PartsBackorderItemResponse;
import com.mekong.workshop.dto.PartsBackorderResponse;
import com.mekong.workshop.dto.PartsReleaseRequest;
import com.mekong.workshop.dto.JobCardDispatchRequest;
import com.mekong.workshop.repository.ServiceBayRepository;
import com.mekong.workshop.repository.AppointmentRepository;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.JobCardStatusHistoryRepository;
import com.mekong.workshop.repository.JobCardChangeLogRepository;
import com.mekong.workshop.repository.JobCardIntakePhotoRepository;
import com.mekong.workshop.repository.QcInspectionRepository;
import com.mekong.workshop.repository.ServiceQuotationRepository;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.ReceptionRepository;
import com.mekong.workshop.repository.ReceptionIntakePhotoRepository;
import com.mekong.workshop.repository.ServiceRequestItemRepository;
import com.mekong.workshop.repository.RecallCampaignRepository;
import com.mekong.workshop.repository.RecallCampaignVinRepository;
import com.mekong.workshop.repository.WorkshopPersonnelRepository;
import com.mekong.workshop.repository.MaintenancePackageRepository;
import com.mekong.workshop.repository.MaintenancePackageOperationRepository;
import com.mekong.workshop.repository.ServiceOperationRepository;
import com.mekong.workshop.repository.WarrantyClaimRepository;
import com.mekong.workshop.repository.InspectionReportRepository;
import com.mekong.workshop.repository.InspectionReportItemRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.ArgumentCaptor;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;

import java.util.Optional;
import java.util.List;
import java.util.UUID;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;

@ExtendWith(MockitoExtension.class)
class JobCardServiceTest {

    @Mock
    private JobCardRepository jobCardRepository;

    @Mock
    private AppointmentRepository appointmentRepository;

    @Mock
    private CustomerVehicleRepository customerVehicleRepository;

    @Mock
    private QcInspectionRepository qcInspectionRepository;

    @Mock
    private ServiceQuotationRepository serviceQuotationRepository;

    @Mock
    private JobCardStatusHistoryRepository statusHistoryRepository;

    @Mock
    private PartsClient partsClient;

    @Mock
    private RecallCampaignRepository recallCampaignRepository;
    @Mock
    private RecallCampaignVinRepository recallCampaignVinRepository;
    @Mock
    private JobTaskRepository jobTaskRepository;
    @Mock
    private WarrantyClaimRepository warrantyClaimRepository;

    @Mock
    private InspectionReportRepository inspectionReportRepository;

    @Mock
    private InspectionReportItemRepository inspectionReportItemRepository;

    @Mock
    private InspectionReportService inspectionReportService;

    @org.mockito.Spy
    private ObjectMapper objectMapper = new ObjectMapper();

    @Mock
    private FinancePaymentVerifier financePaymentVerifier;

    @Mock
    private ReceptionRepository receptionRepository;

    @Mock
    private ServiceRequestItemRepository serviceRequestItemRepository;

    @Mock
    private JobCardChangeLogRepository changeLogRepository;

    @Mock
    private WorkshopPersonnelRepository workshopPersonnelRepository;

    @Mock
    private ServiceBayRepository serviceBayRepository;
    @Mock
    private SimpMessagingTemplate messagingTemplate;

    @Mock
    private MaintenancePackageRepository maintenancePackageRepository;

    @Mock
    private MaintenancePackageOperationRepository maintenancePackageOperationRepository;

    @Mock
    private ServiceOperationRepository serviceOperationRepository;

    @Mock
    private InspectionCatalogService inspectionCatalogService;

    @Mock
    private ReceptionIntakePhotoRepository receptionIntakePhotoRepository;

    @Mock
    private JobCardIntakePhotoRepository jobCardIntakePhotoRepository;

    @InjectMocks
    private JobCardService jobCardService;

    @BeforeEach
    void setUp() {
        jobCardService.setReceptionRepository(receptionRepository);
        jobCardService.setIntakePhotoDependencies(
                receptionIntakePhotoRepository, jobCardIntakePhotoRepository, null);
        jobCardService.setServiceRequestItemRepository(serviceRequestItemRepository);
        jobCardService.setChangeLogRepository(changeLogRepository);
        jobCardService.setWorkshopPersonnelRepository(workshopPersonnelRepository);
        jobCardService.setServiceBayRepository(serviceBayRepository);
        jobCardService.setRecallDependencies(recallCampaignRepository, recallCampaignVinRepository, jobTaskRepository);
        jobCardService.setWarrantyClaimRepository(warrantyClaimRepository);
        jobCardService.setInspectionReportRepository(inspectionReportRepository);
        jobCardService.setInspectionReportItemRepository(inspectionReportItemRepository);
        jobCardService.setInspectionReportService(inspectionReportService);
        jobCardService.setFinancePaymentVerifier(financePaymentVerifier);
        jobCardService.setServiceCatalogDependencies(maintenancePackageRepository,
                maintenancePackageOperationRepository, serviceOperationRepository, inspectionCatalogService);
        lenient().when(customerVehicleRepository.findByVinForUpdate(anyString()))
                .thenAnswer(invocation -> {
                    com.mekong.workshop.entity.CustomerVehicle vehicle =
                            new com.mekong.workshop.entity.CustomerVehicle();
                    vehicle.setVin(invocation.getArgument(0));
                    return Optional.of(vehicle);
                });
        lenient().when(jobCardRepository.findFirstByVinAndStatusNotInOrderByCreatedAtDesc(
                anyString(), anyList())).thenReturn(Optional.empty());
        lenient().when(jobCardRepository.save(any(JobCard.class))).thenAnswer(invocation -> {
            JobCard card = invocation.getArgument(0);
            if (card.getId() == null) {
                card.setId(UUID.randomUUID());
            }

            return card;
        });
    }

    @Test
    void dispatchAssignsEligibleTasksAndReturnsApprovalBlockedTasksAsSkipped() {
        UUID jobCardId = UUID.randomUUID();
        UUID leadId = UUID.randomUUID();
        UUID helperId = UUID.randomUUID();
        Short bayId = 4;
        JobCard card = new JobCard();
        card.setId(jobCardId);
        card.setStatus("INTAKE");
        WorkshopPersonnel lead = new WorkshopPersonnel(leadId, "KTV chính", "TECHNICIAN");
        WorkshopPersonnel helper = new WorkshopPersonnel(helperId, "KTV phụ", "TECHNICIAN");
        ServiceBay bay = mock(ServiceBay.class);
        when(bay.getId()).thenReturn(bayId);
        when(bay.getBayNumber()).thenReturn("B-04");

        JobTask eligible = dispatchTask(jobCardId, "PENDING", "NOT_REQUIRED");
        JobTask eligibleSecond = dispatchTask(jobCardId, "DISPATCHED", "APPROVED");
        JobTask pendingApproval = dispatchTask(jobCardId, "PENDING", "PENDING_APPROVAL");
        JobTask rejected = dispatchTask(jobCardId, "DISPATCHED", "REJECTED");
        JobTask inProgress = dispatchTask(jobCardId, "IN_PROGRESS", "APPROVED");
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(serviceQuotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of());
        when(workshopPersonnelRepository.findByIdForUpdate(leadId)).thenReturn(Optional.of(lead));
        when(workshopPersonnelRepository.findByIdForUpdate(helperId)).thenReturn(Optional.of(helper));
        when(serviceBayRepository.findActiveByIdForUpdate(bayId)).thenReturn(Optional.of(bay));
        when(jobTaskRepository.findByJobCardIdForUpdate(jobCardId))
                .thenReturn(List.of(eligible, eligibleSecond, pendingApproval, rejected, inProgress));

        var result = jobCardService.dispatch(
                jobCardId, new JobCardDispatchRequest(bayId, leadId, helperId), "foreman");

        assertEquals(2, result.dispatchedTaskCount());
        assertEquals(2, result.skippedTasks().size());
        assertEquals("DISPATCHED", eligible.getStatus());
        assertEquals(leadId, eligible.getTechnicianId());
        assertEquals(bayId, eligible.getBayId());
        assertEquals("DISPATCHED", eligibleSecond.getStatus());
        assertEquals(leadId, eligibleSecond.getTechnicianId());
        assertEquals(bayId, eligibleSecond.getBayId());
        assertEquals("PENDING", pendingApproval.getStatus());
        assertEquals("REJECTED", rejected.getApprovalStatus());
        assertEquals("IN_PROGRESS", inProgress.getStatus());
        assertEquals(bayId, card.getPrimaryBayId());
        assertEquals(leadId, card.getLeadTechnicianId());
        assertEquals(helperId, card.getHelperTechnicianId());
        assertEquals("B-04", result.bayNumber());
        assertEquals("KTV chính", result.leadTechnicianName());
        assertEquals(helperId, result.helperTechnicianId());
        assertEquals("KTV phụ", result.helperTechnicianName());
        verify(jobTaskRepository).saveAll(List.of(eligible, eligibleSecond));
        verify(jobTaskRepository).existsByTechnicianIdAndStatusInAndJobCardIdNot(
                leadId, List.of("DISPATCHED", "IN_PROGRESS", "PAUSED"), jobCardId);
        verify(jobTaskRepository).existsByBayIdAndStatusInAndJobCardIdNot(
                bayId, List.of("DISPATCHED", "IN_PROGRESS", "PAUSED"), jobCardId);
        verify(jobCardRepository).save(card);
    }

    @Test
    void dispatchRejectsTechnicianBusyOnAnotherActiveJobCard() {
        UUID jobCardId = UUID.randomUUID();
        UUID technicianId = UUID.randomUUID();
        Short bayId = 4;
        JobCard card = new JobCard();
        card.setId(jobCardId);
        card.setStatus("INTAKE");
        ServiceBay bay = mock(ServiceBay.class);
        when(bay.getId()).thenReturn(bayId);
        when(workshopPersonnelRepository.findByIdForUpdate(technicianId)).thenReturn(Optional.of(
                new WorkshopPersonnel(technicianId, "KTV", "TECHNICIAN")));
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(serviceQuotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of());
        when(serviceBayRepository.findActiveByIdForUpdate(bayId)).thenReturn(Optional.of(bay));
        when(jobCardRepository.countActiveJobCardsUsingTechnician(
                technicianId, jobCardId, List.of("IN_PROGRESS", "QC_PENDING", "QC_PASSED")))
                .thenReturn(1L);

        BusinessException exception = assertThrows(BusinessException.class,
                () -> jobCardService.dispatch(
                        jobCardId, new JobCardDispatchRequest(bayId, technicianId, null), "foreman"));

        assertEquals(HttpStatus.CONFLICT, exception.getStatus());
        assertEquals("TECHNICIAN_BUSY", exception.getCode());
        verify(jobCardRepository, never()).save(card);
    }

    @Test
    void dispatchRejectsBayBusyOnAnotherActiveJobCard() {
        UUID jobCardId = UUID.randomUUID();
        UUID technicianId = UUID.randomUUID();
        Short bayId = 4;
        JobCard card = new JobCard();
        card.setId(jobCardId);
        card.setStatus("INTAKE");
        ServiceBay bay = mock(ServiceBay.class);
        when(bay.getId()).thenReturn(bayId);
        when(workshopPersonnelRepository.findByIdForUpdate(technicianId)).thenReturn(Optional.of(
                new WorkshopPersonnel(technicianId, "KTV", "TECHNICIAN")));
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(serviceQuotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of());
        when(serviceBayRepository.findActiveByIdForUpdate(bayId)).thenReturn(Optional.of(bay));
        when(jobCardRepository.countActiveJobCardsUsingBay(
                bayId, jobCardId, List.of("IN_PROGRESS", "QC_PENDING", "QC_PASSED")))
                .thenReturn(1L);

        BusinessException exception = assertThrows(BusinessException.class,
                () -> jobCardService.dispatch(
                        jobCardId, new JobCardDispatchRequest(bayId, technicianId, null), "foreman"));

        assertEquals(HttpStatus.CONFLICT, exception.getStatus());
        assertEquals("SERVICE_BAY_BUSY", exception.getCode());
        verify(jobCardRepository, never()).save(card);
    }

    @Test
    void policyOnlyJobCardCanBePreapprovedWithoutQuotation() {
        UUID jobCardId = UUID.randomUUID();
        JobCard card = jobCard(jobCardId, "INTAKE");
        card.setBillingMode("WARRANTY_ONLY");
        JobTask policyTask = dispatchTask(jobCardId, "PENDING", "NOT_REQUIRED");
        policyTask.setBillingParty("WARRANTY");
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(policyTask));
        when(jobCardRepository.save(card)).thenReturn(card);

        JobCard updated = jobCardService.updateStatus(jobCardId, "CUSTOMER_APPROVED", "advisor");

        assertEquals("CUSTOMER_APPROVED", updated.getStatus());
        org.mockito.ArgumentCaptor<JobCardStatusHistory> history =
                org.mockito.ArgumentCaptor.forClass(JobCardStatusHistory.class);
        verify(statusHistoryRepository).save(history.capture());
        assertEquals("POLICY_PREAPPROVED", history.getValue().getChangedBy());
        verifyNoInteractions(serviceQuotationRepository);
    }

    @Test
    void policyOnlyCheckoutCreatesZeroInvoiceWithoutApprovedQuotation() {
        UUID jobCardId = UUID.randomUUID();
        JobCard card = jobCard(jobCardId, "QC_PASSED");
        card.setBillingMode("RECALL_ONLY");
        card.setJobCardNumber("JC-RECALL-01");
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(policyTask(jobCardId, "RECALL")));
        when(jobCardRepository.save(card)).thenReturn(card);

        InvoiceDTO invoice = jobCardService.checkout(jobCardId, "advisor");

        assertEquals(java.math.BigDecimal.ZERO.setScale(2), invoice.subtotal());
        assertEquals(java.math.BigDecimal.ZERO.setScale(2), invoice.taxAmount());
        assertEquals(java.math.BigDecimal.ZERO.setScale(2), invoice.totalAmount());
        assertEquals("PAYMENT_PENDING", card.getStatus());
        verifyNoInteractions(serviceQuotationRepository);
    }

    @Test
    void handoverCompletesLinkedRecallCampaignIdempotently() {
        UUID jobCardId = UUID.randomUUID();
        UUID campaignId = UUID.randomUUID();
        UUID campaignVinId = UUID.randomUUID();
        JobCard card = jobCard(jobCardId, "PAYMENT_PENDING");
        card.setVin("RL4BZ3CDX00000001");
        card.setJobCardNumber("JC-RECALL-02");
        card.setBillingMode("RECALL_ONLY");
        card.setRecallCampaignId(campaignId);
        card.setRecallCampaignVinId(campaignVinId);
        RecallCampaignVin campaignVin = new RecallCampaignVin();
        campaignVin.setId(campaignVinId);
        campaignVin.setCampaignId(campaignId);
        campaignVin.setVin(card.getVin());
        campaignVin.setCompletionStatus("NOT_STARTED");
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(policyTask(jobCardId, "RECALL")));
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(jobCardRepository.save(card)).thenReturn(card);
        when(recallCampaignVinRepository.findByIdForUpdate(campaignVinId))
                .thenReturn(Optional.of(campaignVin));

        JobCard completed = jobCardService.handover(jobCardId, "advisor");
        jobCardService.handover(jobCardId, "advisor");

        assertEquals("COMPLETED", completed.getStatus());
        assertEquals("COMPLETED", campaignVin.getCompletionStatus());
        assertTrue(campaignVin.isResolved());
        assertEquals("JC-RECALL-02", campaignVin.getJobCardNumber());
        assertTrue(campaignVin.getCompletedAt() != null);
        verify(recallCampaignVinRepository, times(1)).save(campaignVin);
        verify(financePaymentVerifier, never()).requirePaid(anyString(), eq(jobCardId), any());
    }

    @Test
    void dispatchRejectsCurrentQuoteAwaitingCustomerDecision() {
        UUID jobCardId = UUID.randomUUID();
        UUID leadId = UUID.randomUUID();
        JobCard card = new JobCard();
        card.setId(jobCardId);
        card.setStatus("INTAKE");
        ServiceQuotation quotation = new ServiceQuotation();
        quotation.setCurrent(true);
        quotation.setStatus("SENT_TO_CUSTOMER");
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(serviceQuotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of(quotation));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> jobCardService.dispatch(jobCardId, new JobCardDispatchRequest(null, leadId, null), "foreman"));

        assertEquals("JOB_CARD_QUOTATION_LOCKED", exception.getCode());
        assertEquals(HttpStatus.CONFLICT, exception.getStatus());
        verifyNoInteractions(workshopPersonnelRepository);
    }

    @Test
    void refusesToStartApprovedCardWithoutTeamOrDispatchedTask() {
        UUID jobCardId = UUID.randomUUID();
        JobCard card = new JobCard();
        card.setId(jobCardId);
        card.setStatus("CUSTOMER_APPROVED");
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of());

        BusinessException exception = assertThrows(BusinessException.class,
                () -> jobCardService.updateStatus(jobCardId, "IN_PROGRESS", "foreman"));

        assertEquals("DISPATCH_REQUIRED", exception.getCode());
        assertEquals(HttpStatus.CONFLICT, exception.getStatus());
        verify(jobCardRepository, never()).save(card);
    }

    @Test
    void technicianVisibilityRequiresHandedOffCardAndAssignment() {
        UUID jobCardId = UUID.randomUUID();
        UUID technicianId = UUID.randomUUID();
        JobCard card = new JobCard();
        card.setId(jobCardId);
        card.setHandedOffAt(java.time.LocalDateTime.now());
        when(jobCardRepository.findById(jobCardId)).thenReturn(Optional.of(card));
        when(workshopPersonnelRepository.findByLoginUsernameAndRoleCodeAndActiveTrue("tech", "TECHNICIAN"))
                .thenReturn(Optional.of(new WorkshopPersonnel(
                        technicianId, "KTV", "TECHNICIAN", "tech")));
        when(jobTaskRepository.existsByJobCardIdAndTechnicianId(jobCardId, technicianId)).thenReturn(true);
        var authentication = new UsernamePasswordAuthenticationToken("tech", "token",
                List.of(new SimpleGrantedAuthority("ROLE_TECHNICIAN")));

        assertSame(card, jobCardService.getVisibleToStaff(jobCardId, authentication));
        card.setHandedOffAt(null);

        BusinessException exception = assertThrows(BusinessException.class,
                () -> jobCardService.getVisibleToStaff(jobCardId, authentication));
        assertEquals("JOB_CARD_NOT_FOUND", exception.getCode());
    }

    @Test
    void advisorListIsScopedToCardsTheyOwnOrHandedOff() {
        UUID advisorId = UUID.randomUUID();
        JobCard card = new JobCard();
        List<JobCard> expected = List.of(card);
        when(workshopPersonnelRepository.findByLoginUsernameAndRoleCodeAndActiveTrue(
                "advisor", "SERVICE_ADVISOR")).thenReturn(Optional.of(
                        new WorkshopPersonnel(advisorId, "Cố vấn", "SERVICE_ADVISOR", "advisor")));
        when(jobCardRepository.findByServiceAdvisorIdOrHandedOffBy(advisorId, advisorId))
                .thenReturn(expected);
        var authentication = new UsernamePasswordAuthenticationToken("advisor", "token",
                List.of(new SimpleGrantedAuthority("ROLE_SERVICE_ADVISOR")));

        assertSame(expected, jobCardService.getVisibleToStaff(authentication));
    }

    @Test
    void jwtSubjectUuidFallsBackToUsernameForAdvisorCardAndChangeLogAccess() {
        UUID advisorId = UUID.randomUUID();
        UUID jobCardId = UUID.randomUUID();
        JobCard card = new JobCard();
        card.setId(jobCardId);
        card.setServiceAdvisorId(advisorId);
        List<JobCard> expected = List.of(card);
        var authentication = jwtAuthentication("service.advisor", "ROLE_SERVICE_ADVISOR");
        when(workshopPersonnelRepository.findByLoginUsernameAndRoleCodeAndActiveTrue(
                "service.advisor", "SERVICE_ADVISOR"))
                .thenReturn(Optional.of(personnel(advisorId, "SERVICE_ADVISOR")));
        when(jobCardRepository.findByServiceAdvisorIdOrHandedOffBy(advisorId, advisorId))
                .thenReturn(expected);
        when(jobCardRepository.findById(jobCardId)).thenReturn(Optional.of(card));
        List<JobCardChangeLog> expectedLogs = List.of(new JobCardChangeLog());
        when(changeLogRepository.findByJobCardIdOrderByChangedAtAscIdAsc(jobCardId)).thenReturn(expectedLogs);

        assertSame(expected, jobCardService.getVisibleToStaff(authentication));
        assertSame(card, jobCardService.getVisibleToStaff(jobCardId, authentication));
        assertSame(expectedLogs, jobCardService.getChangeLogs(jobCardId, null, authentication));
    }

    @Test
    void foremanListContainsOnlyHandedOffCardsAndManagersSeeAll() {
        List<JobCard> expected = List.of(new JobCard());
        when(jobCardRepository.findByHandedOffAtIsNotNull()).thenReturn(expected);
        when(jobCardRepository.findAll()).thenReturn(expected);
        var foreman = new UsernamePasswordAuthenticationToken("foreman", "token",
                List.of(new SimpleGrantedAuthority("ROLE_FOREMAN_QC")));
        assertSame(expected, jobCardService.getVisibleToStaff(foreman));
        for (String role : List.of("MANAGER", "SYSTEM_ADMIN", "GENERAL_MANAGER")) {
            var manager = new UsernamePasswordAuthenticationToken(role.toLowerCase(), "token",
                    List.of(new SimpleGrantedAuthority("ROLE_" + role)));
            assertSame(expected, jobCardService.getVisibleToStaff(manager));
        }
        verify(jobCardRepository).findByHandedOffAtIsNotNull();
        verify(jobCardRepository, times(3)).findAll();
    }

    @Test
    void foremanCanViewCompletedOrClosedHistoricalCardWithoutHandedOffAtButNotOpenDraft() {
        UUID completedId = UUID.randomUUID();
        JobCard completedCard = jobCard(completedId, "COMPLETED");
        completedCard.setHandedOffAt(null);
        UUID closedId = UUID.randomUUID();
        JobCard closedCard = jobCard(closedId, "CLOSED");
        closedCard.setHandedOffAt(null);
        UUID draftId = UUID.randomUUID();
        JobCard draftCard = jobCard(draftId, "DRAFT");
        draftCard.setHandedOffAt(null);

        when(jobCardRepository.findById(completedId)).thenReturn(Optional.of(completedCard));
        when(jobCardRepository.findById(closedId)).thenReturn(Optional.of(closedCard));
        when(jobCardRepository.findById(draftId)).thenReturn(Optional.of(draftCard));
        var foreman = new UsernamePasswordAuthenticationToken("foreman.qc", "token",
                List.of(new SimpleGrantedAuthority("ROLE_FOREMAN_QC")));

        assertSame(completedCard, jobCardService.getVisibleToStaff(completedId, foreman));
        assertSame(closedCard, jobCardService.getVisibleToStaff(closedId, foreman));
        BusinessException exception = assertThrows(BusinessException.class,
                () -> jobCardService.getVisibleToStaff(draftId, foreman));
        assertEquals("JOB_CARD_NOT_FOUND", exception.getCode());
    }

    @Test
    void technicianCanViewAssignedCompletedHistoricalCardWithoutHandedOffAtButNotOpenUnHandedOffCard() {
        UUID technicianId = UUID.randomUUID();
        UUID completedId = UUID.randomUUID();
        JobCard completedCard = jobCard(completedId, "COMPLETED");
        completedCard.setHandedOffAt(null);
        UUID openId = UUID.randomUUID();
        JobCard openCard = jobCard(openId, "IN_PROGRESS");
        openCard.setHandedOffAt(null);

        when(workshopPersonnelRepository.findByLoginUsernameAndRoleCodeAndActiveTrue("tech.staff01", "TECHNICIAN"))
                .thenReturn(Optional.of(new WorkshopPersonnel(
                        technicianId, "KTV A", "TECHNICIAN", "tech.staff01")));
        when(jobCardRepository.findById(completedId)).thenReturn(Optional.of(completedCard));
        when(jobCardRepository.findById(openId)).thenReturn(Optional.of(openCard));
        when(jobTaskRepository.existsByJobCardIdAndTechnicianId(completedId, technicianId)).thenReturn(true);
        when(jobCardRepository.findByLeadTechnicianIdOrHelperTechnicianId(technicianId, technicianId))
                .thenReturn(List.of());
        JobTask finishedTask = new JobTask();
        finishedTask.setJobCardId(completedId);
        JobTask openTask = new JobTask();
        openTask.setJobCardId(openId);
        when(jobTaskRepository.findByTechnicianId(technicianId)).thenReturn(List.of(finishedTask, openTask));
        when(jobCardRepository.findAllById(any())).thenReturn(List.of(completedCard, openCard));

        var technician = new UsernamePasswordAuthenticationToken("tech.staff01", "token",
                List.of(new SimpleGrantedAuthority("ROLE_TECHNICIAN")));

        assertSame(completedCard, jobCardService.getVisibleToStaff(completedId, technician));
        assertEquals(List.of(completedCard), jobCardService.getVisibleToStaff(technician));
        BusinessException exception = assertThrows(BusinessException.class,
                () -> jobCardService.getVisibleToStaff(openId, technician));
        assertEquals("JOB_CARD_NOT_FOUND", exception.getCode());
    }

    @Test
    void repositoryListQueriesAllowHistoricalCompletedCardsWhileRequiringHandoffForOpenCards() throws Exception {
        var cardQueryMethod = JobCardRepository.class.getMethod("findVisibleForList",
                String.class, UUID.class, UUID.class, boolean.class, String.class,
                boolean.class, String.class, boolean.class, LocalDateTime.class,
                boolean.class, LocalDateTime.class, boolean.class, LocalDateTime.class,
                List.class, org.springframework.data.domain.Pageable.class);
        String cardJpql = cardQueryMethod.getAnnotation(org.springframework.data.jpa.repository.Query.class).value();
        assertTrue(cardJpql.contains("card.handedOffAt is not null or card.status in ('COMPLETED', 'CLOSED')"));

        var taskQueryMethod = JobTaskRepository.class.getMethod("findTechnicianTasksForList",
                UUID.class, UUID.class, boolean.class, boolean.class, boolean.class, String.class,
                boolean.class, LocalDateTime.class, boolean.class, LocalDateTime.class,
                boolean.class, LocalDateTime.class, List.class, List.class,
                org.springframework.data.domain.Pageable.class);
        String taskJpql = taskQueryMethod.getAnnotation(org.springframework.data.jpa.repository.Query.class).value();
        assertTrue(taskJpql.contains("card.handedOffAt is not null"));
        assertTrue(taskJpql.contains("card.status in ('COMPLETED', 'CLOSED') and task.status = 'FINISHED'"));
    }

    @Test
    void createFromReceptionCopiesReceptionPhotosToJobCardTableAndIntakeImagesJson() throws Exception {
        UUID receptionId = UUID.randomUUID();
        Reception reception = new Reception();
        reception.setId(receptionId);
        reception.setStatus("RECEIVED");
        reception.setVin("RL4BZ3CDX00000001");
        reception.setCustomerId(UUID.randomUUID());
        reception.setCreatedBy("service.advisor");
        reception.setOdometerAtReception(12500);
        reception.setFuelLevel("HALF");
        reception.setPreliminarySymptoms("Kiểm tra phanh");
        reception.setPreliminaryFindings("Má phanh mòn");

        ReceptionIntakePhoto first = new ReceptionIntakePhoto(
                receptionId,
                "receptions/" + receptionId + "/intake/photo-1.jpg",
                "http://localhost:9000/mekong-workshop/receptions/" + receptionId + "/intake/photo-1.jpg",
                "image/jpeg");
        first.setCreatedAt(LocalDateTime.of(2026, 12, 18, 9, 0, 0));
        ReceptionIntakePhoto second = new ReceptionIntakePhoto(
                receptionId,
                "receptions/" + receptionId + "/intake/photo-2.png",
                "http://localhost:9000/mekong-workshop/receptions/" + receptionId + "/intake/photo-2.png",
                "image/png");
        second.setCreatedAt(LocalDateTime.of(2026, 12, 18, 9, 1, 0));

        when(receptionRepository.findByIdForUpdate(receptionId)).thenReturn(Optional.of(reception));
        when(serviceRequestItemRepository.findByReceptionIdOrderByCreatedAtAscIdAsc(receptionId))
                .thenReturn(List.of());
        when(receptionIntakePhotoRepository.findByReceptionIdOrderByCreatedAtAscIdAsc(receptionId))
                .thenReturn(List.of(first, second));
        when(customerVehicleRepository.existsById(reception.getVin())).thenReturn(true);
        when(workshopPersonnelRepository.findByLoginUsernameAndRoleCodeAndActiveTrue(
                "service.advisor", "SERVICE_ADVISOR"))
                .thenReturn(Optional.of(personnel(UUID.randomUUID(), "SERVICE_ADVISOR")));
        when(workshopPersonnelRepository.findFirstByRoleCodeAndActiveTrueOrderByIdAsc("FOREMAN_QC"))
                .thenReturn(Optional.of(personnel(UUID.randomUUID(), "FOREMAN_QC")));
        when(jobTaskRepository.save(any(JobTask.class))).thenAnswer(invocation -> invocation.getArgument(0));

        var result = jobCardService.createFromReception(receptionId, null, "service.advisor");

        List<String> parsedUrls = objectMapper.readValue(
                result.jobCard().getIntakeImages(),
                objectMapper.getTypeFactory().constructCollectionType(List.class, String.class));
        assertEquals(List.of(first.getPhotoUrl(), second.getPhotoUrl()), parsedUrls);

        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<JobCardIntakePhoto>> photosCaptor = ArgumentCaptor.forClass(List.class);
        verify(jobCardIntakePhotoRepository).saveAll(photosCaptor.capture());
        List<JobCardIntakePhoto> savedPhotos = photosCaptor.getValue();
        assertEquals(2, savedPhotos.size());
        assertEquals(result.jobCard().getId(), savedPhotos.get(0).getJobCardId());
        assertEquals(first.getObjectKey(), savedPhotos.get(0).getObjectKey());
        assertEquals(first.getPhotoUrl(), savedPhotos.get(0).getPhotoUrl());
        assertEquals("image/jpeg", savedPhotos.get(0).getContentType());
        assertEquals(first.getCreatedAt().atZone(java.time.ZoneId.of("Asia/Ho_Chi_Minh")).toOffsetDateTime(),
                savedPhotos.get(0).getCreatedAt());
        assertEquals(result.jobCard().getId(), savedPhotos.get(1).getJobCardId());
        assertEquals(second.getObjectKey(), savedPhotos.get(1).getObjectKey());
        assertEquals(second.getPhotoUrl(), savedPhotos.get(1).getPhotoUrl());
        assertEquals("image/png", savedPhotos.get(1).getContentType());
        assertEquals(second.getCreatedAt().atZone(java.time.ZoneId.of("Asia/Ho_Chi_Minh")).toOffsetDateTime(),
                savedPhotos.get(1).getCreatedAt());
    }

    @Test
    void createFromReceptionWithNoPhotosKeepsEmptyJsonArrayAndSkipsPhotoTableInsert() {
        UUID receptionId = UUID.randomUUID();
        Reception reception = new Reception();
        reception.setId(receptionId);
        reception.setStatus("RECEIVED");
        reception.setVin("RL4BZ3CDX00000001");
        reception.setCustomerId(UUID.randomUUID());
        reception.setCreatedBy("service.advisor");
        reception.setOdometerAtReception(12500);
        reception.setFuelLevel("HALF");
        reception.setPreliminarySymptoms("Kiểm tra tổng quát");

        when(receptionRepository.findByIdForUpdate(receptionId)).thenReturn(Optional.of(reception));
        when(serviceRequestItemRepository.findByReceptionIdOrderByCreatedAtAscIdAsc(receptionId))
                .thenReturn(List.of());
        when(receptionIntakePhotoRepository.findByReceptionIdOrderByCreatedAtAscIdAsc(receptionId))
                .thenReturn(List.of());
        when(customerVehicleRepository.existsById(reception.getVin())).thenReturn(true);
        when(workshopPersonnelRepository.findByLoginUsernameAndRoleCodeAndActiveTrue(
                "service.advisor", "SERVICE_ADVISOR"))
                .thenReturn(Optional.of(personnel(UUID.randomUUID(), "SERVICE_ADVISOR")));
        when(workshopPersonnelRepository.findFirstByRoleCodeAndActiveTrueOrderByIdAsc("FOREMAN_QC"))
                .thenReturn(Optional.of(personnel(UUID.randomUUID(), "FOREMAN_QC")));
        when(jobTaskRepository.save(any(JobTask.class))).thenAnswer(invocation -> invocation.getArgument(0));

        var result = jobCardService.createFromReception(receptionId, null, "service.advisor");

        assertEquals("[]", result.jobCard().getIntakeImages());
        verify(jobCardIntakePhotoRepository, never()).saveAll(any());
    }

    @Test
    void createFromAppointmentWithReceptionCopiesReceptionPhotosAndPreservesOrder() throws Exception {
        UUID appointmentId = UUID.randomUUID();
        UUID receptionId = UUID.randomUUID();
        UUID advisorId = UUID.randomUUID();
        UUID foremanId = UUID.randomUUID();
        Appointment appointment = new Appointment();
        appointment.setId(appointmentId);
        appointment.setVin("RL4BZ3CDX00000001");
        appointment.setCustomerId(UUID.randomUUID());
        appointment.setServiceType("PERIODIC_MAINTENANCE");
        appointment.setStatus("ARRIVED");

        Reception reception = new Reception();
        reception.setId(receptionId);
        reception.setAppointmentId(appointmentId);
        reception.setStatus("RECEIVED");
        reception.setVin(appointment.getVin());
        reception.setCustomerId(appointment.getCustomerId());
        reception.setOdometerAtReception(10000);
        reception.setFuelLevel("FULL");

        ReceptionIntakePhoto p1 = new ReceptionIntakePhoto(
                receptionId,
                "receptions/" + receptionId + "/intake/1.jpg",
                "http://localhost:9000/mekong-workshop/receptions/" + receptionId + "/intake/1.jpg",
                "image/jpeg");
        ReceptionIntakePhoto p2 = new ReceptionIntakePhoto(
                receptionId,
                "receptions/" + receptionId + "/intake/2.jpg",
                "http://localhost:9000/mekong-workshop/receptions/" + receptionId + "/intake/2.jpg",
                "image/jpeg");

        when(appointmentRepository.findByIdForUpdate(appointmentId)).thenReturn(Optional.of(appointment));
        when(jobCardRepository.findByAppointmentId(appointmentId)).thenReturn(Optional.empty());
        when(receptionRepository.findFirstByAppointmentIdAndStatusNotOrderByCreatedAtDesc(
                appointmentId, "CANCELLED")).thenReturn(Optional.of(reception));
        when(receptionIntakePhotoRepository.findByReceptionIdOrderByCreatedAtAscIdAsc(receptionId))
                .thenReturn(List.of(p1, p2));
        when(serviceRequestItemRepository.findByReceptionIdOrderByCreatedAtAscIdAsc(receptionId))
                .thenReturn(List.of());
        when(customerVehicleRepository.existsById(appointment.getVin())).thenReturn(true);
        when(workshopPersonnelRepository.findByIdAndRoleCodeAndActiveTrue(advisorId, "SERVICE_ADVISOR"))
                .thenReturn(Optional.of(personnel(advisorId, "SERVICE_ADVISOR")));
        when(workshopPersonnelRepository.findByIdAndRoleCodeAndActiveTrue(foremanId, "FOREMAN_QC"))
                .thenReturn(Optional.of(personnel(foremanId, "FOREMAN_QC")));

        JobCard requestCard = new JobCard();
        requestCard.setServiceAdvisorId(advisorId);
        requestCard.setForemanId(foremanId);
        requestCard.setInitialSymptoms("Bảo dưỡng 10.000 km");
        requestCard.setIntakeImages("[\"http://localhost:9000/mekong-workshop/existing.jpg\"]");

        var result = jobCardService.createFromAppointmentResult(appointmentId, requestCard, "service.advisor");

        List<String> parsedUrls = objectMapper.readValue(
                result.jobCard().getIntakeImages(),
                objectMapper.getTypeFactory().constructCollectionType(List.class, String.class));
        assertEquals(List.of(
                "http://localhost:9000/mekong-workshop/existing.jpg",
                p1.getPhotoUrl(),
                p2.getPhotoUrl()), parsedUrls);

        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<JobCardIntakePhoto>> photosCaptor = ArgumentCaptor.forClass(List.class);
        verify(jobCardIntakePhotoRepository).saveAll(photosCaptor.capture());
        assertEquals(2, photosCaptor.getValue().size());
        assertEquals(p1.getObjectKey(), photosCaptor.getValue().get(0).getObjectKey());
        assertEquals(p2.getObjectKey(), photosCaptor.getValue().get(1).getObjectKey());
    }

    @Test
    void identitySystemAdminAndGeneralManagerCanOverrideWarrantyEligibility() {
        long claimId = 501L;
        for (String role : List.of("SYSTEM_ADMIN", "GENERAL_MANAGER")) {
            UUID receptionId = UUID.randomUUID();
            UUID foremanId = UUID.randomUUID();
            String vin = "RL4BZ3CDX00000001";

            Reception reception = new Reception();
            reception.setId(receptionId);
            reception.setStatus("RECEIVED");
            reception.setVin(vin);
            reception.setCustomerId(UUID.randomUUID());
            reception.setCreatedBy("service.advisor");

            com.mekong.workshop.entity.CustomerVehicle vehicle =
                    new com.mekong.workshop.entity.CustomerVehicle();
            vehicle.setVin(vin);
            vehicle.setWarrantyEndDate(LocalDate.now().minusDays(1));

            WarrantyClaim claim = new WarrantyClaim();
            claim.setId(claimId);
            claim.setVin(vin);
            claim.setStatus("APPROVED");
            claim.setIssueDescription("Warranty repair");

            when(receptionRepository.findByIdForUpdate(receptionId)).thenReturn(Optional.of(reception));
            when(jobCardRepository.findFirstByReceptionIdAndStatusNotInOrderByCreatedAtDesc(
                    receptionId, List.of("COMPLETED", "CLOSED", "CANCELLED", "INSPECTION_COMPLETED")))
                    .thenReturn(Optional.empty());
            when(serviceRequestItemRepository.findByReceptionIdOrderByCreatedAtAscIdAsc(receptionId))
                    .thenReturn(List.of());
            when(customerVehicleRepository.existsById(vin)).thenReturn(true);
            when(customerVehicleRepository.findByVinForUpdate(vin)).thenReturn(Optional.of(vehicle));
            lenient().when(workshopPersonnelRepository.findByLoginUsernameAndRoleCodeAndActiveTrue(
                    anyString(), eq("SERVICE_ADVISOR"))).thenReturn(Optional.empty());
            when(workshopPersonnelRepository.findByLoginUsernameAndRoleCodeAndActiveTrue(
                    "service.advisor", "SERVICE_ADVISOR"))
                    .thenReturn(Optional.of(personnel(UUID.randomUUID(), "SERVICE_ADVISOR")));
            when(workshopPersonnelRepository.findByIdAndRoleCodeAndActiveTrue(foremanId, "FOREMAN_QC"))
                    .thenReturn(Optional.of(personnel(foremanId, "FOREMAN_QC")));
            when(warrantyClaimRepository.findByIdForUpdate(claimId)).thenReturn(Optional.of(claim));
            when(warrantyClaimRepository.save(claim)).thenReturn(claim);
            when(jobTaskRepository.save(any(JobTask.class)))
                    .thenAnswer(invocation -> invocation.getArgument(0));

            var authentication = new UsernamePasswordAuthenticationToken(
                    role.toLowerCase(), "token",
                    List.of(new SimpleGrantedAuthority("ROLE_" + role)));
            var request = new com.mekong.workshop.dto.JobCardFromReceptionRequest(
                    foremanId, null, null, null, claimId, "WARRANTY_ONLY",
                    true, "WARRANTY_CLAIM", "Approved warranty override");

            var result = jobCardService.createFromReception(receptionId, request, authentication);

            assertTrue(result.jobCard().getWarrantyOverride());
            assertEquals("WARRANTY_ONLY", result.jobCard().getBillingMode());
            verify(warrantyClaimRepository).save(claim);
            claimId++;
        }
    }

    @Test
    void jobCardListQueryScopesRoleAndAppliesStatusAndDateFiltersInRepository() {
        var manager = new UsernamePasswordAuthenticationToken("manager", "token",
                List.of(new SimpleGrantedAuthority("ROLE_MANAGER")));
        LocalDate fromDate = LocalDate.of(2026, 12, 1);
        LocalDate toDate = LocalDate.of(2026, 12, 7);
        var pageable = PageRequest.of(2, 25);
        var expected = new PageImpl<>(List.of(jobCard(UUID.randomUUID(), "IN_PROGRESS")), pageable, 61);
        when(jobCardRepository.findVisibleForList(
                eq("ALL"),
                eq(UUID.fromString("00000000-0000-0000-0000-000000000000")),
                eq(UUID.fromString("00000000-0000-0000-0000-000000000000")),
                eq(true), eq("RL4BZ3CDX00000001"),
                eq(true), eq("IN_PROGRESS"),
                eq(true), eq(fromDate.atStartOfDay()),
                eq(true), eq(toDate.plusDays(1).atStartOfDay()),
                eq(true), any(LocalDateTime.class), anyList(), eq(pageable))).thenReturn(expected);

        assertSame(expected, jobCardService.getVisibleForList(
                manager, "RL4BZ3CDX00000001", " in_progress ", fromDate, toDate,
                false, pageable));

        verify(jobCardRepository).findVisibleForList(
                eq("ALL"),
                eq(UUID.fromString("00000000-0000-0000-0000-000000000000")),
                eq(UUID.fromString("00000000-0000-0000-0000-000000000000")),
                eq(true), eq("RL4BZ3CDX00000001"),
                eq(true), eq("IN_PROGRESS"),
                eq(true), eq(fromDate.atStartOfDay()),
                eq(true), eq(toDate.plusDays(1).atStartOfDay()),
                eq(true), any(LocalDateTime.class), anyList(), eq(pageable));
    }

    private JobTask dispatchTask(UUID jobCardId, String status, String approvalStatus) {
        JobTask task = new JobTask();
        task.setId(UUID.randomUUID());
        task.setJobCardId(jobCardId);
        task.setTaskName("Task " + status + " " + approvalStatus);
        task.setStatus(status);
        task.setApprovalStatus(approvalStatus);
        return task;
    }

    private JwtAuthenticationToken jwtAuthentication(String username, String role) {
        Jwt jwt = Jwt.withTokenValue("test-token")
                .header("alg", "none")
                .subject(UUID.randomUUID().toString())
                .claim("username", username)
                .build();
        return new JwtAuthenticationToken(jwt, List.of(new SimpleGrantedAuthority(role)));
    }

    @Test
    void createAddsFreeTaskForActiveUnresolvedRecall() {
        UUID campaignId = UUID.randomUUID();
        RecallCampaignEntity campaign = new RecallCampaignEntity();
        campaign.setId(campaignId);
        campaign.setDefaultTaskName("Recall brake inspection");
        campaign.setStatus("ACTIVE");
        RecallCampaignVin link = new RecallCampaignVin();
        link.setId(UUID.randomUUID());
        link.setCampaignId(campaignId);
        link.setVin("RL4BZ3CDX00000001");
        link.setCompletionStatus("NOT_STARTED");
        when(recallCampaignRepository.findByStatus("ACTIVE")).thenReturn(List.of(campaign));
        when(recallCampaignVinRepository.findByVinAndResolvedFalseAndCampaignIdIn(
                "RL4BZ3CDX00000001", List.of(campaignId))).thenReturn(List.of(link));
        when(recallCampaignRepository.findById(campaignId)).thenReturn(Optional.of(campaign));
        when(customerVehicleRepository.existsById("RL4BZ3CDX00000001")).thenReturn(true);
        jobCardService.setRecallDependencies(recallCampaignRepository, recallCampaignVinRepository, jobTaskRepository);
        JobCard card = new JobCard();
        card.setVin("RL4BZ3CDX00000001");
        card.setCustomerId(UUID.randomUUID());
        card.setServiceAdvisorId(UUID.randomUUID());
        card.setForemanId(UUID.randomUUID());
        card.setIntakeOdometer(1000);
        card.setFuelLevel("HALF");
        card.setInitialSymptoms("Recall");
        jobCardService.create(card, "advisor");

        ArgumentCaptor<com.mekong.workshop.entity.JobTask> captor =
                ArgumentCaptor.forClass(com.mekong.workshop.entity.JobTask.class);
        verify(jobTaskRepository).save(captor.capture());
        assertEquals("Recall brake inspection", captor.getValue().getTaskName());
        assertEquals("RECALL", captor.getValue().getTaskType());
        assertEquals("RECALL", captor.getValue().getBillingParty());
        assertEquals("NOT_REQUIRED", captor.getValue().getApprovalStatus());
        assertEquals(0, captor.getValue().getHourlyRate().signum());
    }

    @Test
    void createDoesNotDuplicateExistingRecallTask() {
        UUID campaignId = UUID.randomUUID();
        RecallCampaignEntity campaign = new RecallCampaignEntity();
        campaign.setId(campaignId);
        campaign.setDefaultTaskName("Recall brake inspection");
        campaign.setStatus("ACTIVE");
        RecallCampaignVin link = new RecallCampaignVin();
        link.setId(UUID.randomUUID());
        link.setCampaignId(campaignId);
        link.setVin("RL4BZ3CDX00000001");
        link.setCompletionStatus("NOT_STARTED");
        when(recallCampaignRepository.findByStatus("ACTIVE")).thenReturn(List.of(campaign));
        when(recallCampaignVinRepository.findByVinAndResolvedFalseAndCampaignIdIn(
                "RL4BZ3CDX00000001", List.of(campaignId))).thenReturn(List.of(link));
        when(recallCampaignRepository.findById(campaignId)).thenReturn(Optional.of(campaign));
        when(customerVehicleRepository.existsById("RL4BZ3CDX00000001")).thenReturn(true);
        when(jobTaskRepository.existsByJobCardIdAndTaskName(any(), eq("Recall brake inspection"))).thenReturn(true);
        jobCardService.setRecallDependencies(recallCampaignRepository, recallCampaignVinRepository, jobTaskRepository);
        JobCard card = new JobCard();
        card.setVin("RL4BZ3CDX00000001"); card.setCustomerId(UUID.randomUUID());
        card.setServiceAdvisorId(UUID.randomUUID()); card.setForemanId(UUID.randomUUID());
        card.setIntakeOdometer(1000); card.setFuelLevel("HALF"); card.setInitialSymptoms("Recall");
        jobCardService.create(card, "advisor");

        verify(jobTaskRepository, never()).save(any(JobTask.class));
    }

    @Test
    void createAlwaysStartsInIntakeRegardlessOfClientStatus() {
        JobCard card = jobCard(UUID.randomUUID(), "COMPLETED");
        card.setVin("RL4BZ3CDX00000001");
        card.setServiceAdvisorId(UUID.randomUUID());
        card.setForemanId(UUID.randomUUID());
        card.setIntakeOdometer(1000);
        card.setFuelLevel("HALF");
        card.setInitialSymptoms("Test");
        when(customerVehicleRepository.existsById(card.getVin())).thenReturn(true);
        when(jobCardRepository.save(card)).thenReturn(card);

        JobCard created = jobCardService.create(card, "advisor");

        assertEquals("INTAKE", created.getStatus());
        assertNull(created.getHandedOffAt());
        assertNull(created.getHandedOffBy());
        verify(statusHistoryRepository).save(any(JobCardStatusHistory.class));
    }

    @Test
    void manualJobCardIsCreatedAsUnhandedOffDraftWithoutStartTime() {
        JobCard card = jobCard(UUID.randomUUID(), "IN_PROGRESS");
        card.setVin("RL4BZ3CDX00000001");
        card.setServiceAdvisorId(UUID.randomUUID());
        when(customerVehicleRepository.existsById(card.getVin())).thenReturn(true);
        when(jobCardRepository.save(card)).thenReturn(card);

        JobCard created = jobCardService.createDraft(card, "advisor");

        assertEquals("DRAFT", created.getStatus());
        assertNull(created.getHandedOffAt());
        assertNull(created.getHandedOffBy());
        assertNull(created.getStartTime());
        verify(statusHistoryRepository).save(any(JobCardStatusHistory.class));
        verify(jobTaskRepository, never()).save(any(JobTask.class));
    }

    @Test
    void createFromReceptionCopiesIntakeAndCreatesPendingApprovalDiagnosisTask() {
        UUID receptionId = UUID.randomUUID();
        Reception reception = new Reception();
        reception.setId(receptionId);
        reception.setStatus("RECEIVED");
        reception.setVin("RL4BZ3CDX00000001");
        reception.setCustomerId(UUID.randomUUID());
        reception.setCreatedBy("service.advisor");
        reception.setPreliminarySymptoms("Phanh phát tiếng kêu");
        reception.setPreliminaryFindings("Cần kiểm tra hệ thống phanh");
        reception.setCheckInNote("[CHỈ KIỂM TRA] Khách yêu cầu kiểm tra");
        reception.setAdditionalDamageNote("Vết xước cản trước");
        reception.setOdometerAtReception(12000);
        reception.setFuelLevel("HALF");
        ServiceRequestItem item = new ServiceRequestItem();
        item.setId(UUID.randomUUID());
        item.setItemType("DIAGNOSTIC");
        item.setItemCode("CUSTOMER_INSPECTION");
        item.setNameSnapshot("Kiểm tra phanh");
        item.setApprovalStatus("PENDING_APPROVAL");
        when(receptionRepository.findByIdForUpdate(receptionId)).thenReturn(Optional.of(reception));
        when(serviceRequestItemRepository.findByReceptionIdOrderByCreatedAtAscIdAsc(receptionId))
                .thenReturn(List.of(item));
        when(customerVehicleRepository.existsById(reception.getVin())).thenReturn(true);
        UUID advisorId = UUID.randomUUID();
        UUID foremanId = UUID.randomUUID();
        when(workshopPersonnelRepository.findByLoginUsernameAndRoleCodeAndActiveTrue(
                "service.advisor", "SERVICE_ADVISOR"))
                .thenReturn(Optional.of(personnel(advisorId, "SERVICE_ADVISOR")));
        when(workshopPersonnelRepository.findFirstByRoleCodeAndActiveTrueOrderByIdAsc("FOREMAN_QC"))
                .thenReturn(Optional.of(personnel(foremanId, "FOREMAN_QC")));
        when(jobTaskRepository.save(any(JobTask.class))).thenAnswer(invocation -> invocation.getArgument(0));
        jobCardService.setRecallDependencies(recallCampaignRepository, recallCampaignVinRepository, jobTaskRepository);

        var result = jobCardService.createFromReception(receptionId, null, "service.advisor");

        assertEquals(true, result.created());
        assertEquals(receptionId, result.jobCard().getReceptionId());
        assertEquals(reception.getVin(), result.jobCard().getVin());
        assertEquals(reception.getCustomerId(), result.jobCard().getCustomerId());
        assertEquals(12000, result.jobCard().getIntakeOdometer());
        assertEquals("HALF", result.jobCard().getFuelLevel());
        assertEquals(advisorId, result.jobCard().getServiceAdvisorId());
        assertEquals(foremanId, result.jobCard().getForemanId());
        assertTrue(result.jobCard().getHandedOffAt() != null);
        assertEquals(advisorId, result.jobCard().getHandedOffBy());
        assertTrue(result.jobCard().getInitialSymptoms().contains("[CHỈ KIỂM TRA]"));
        assertTrue(result.jobCard().getInitialSymptoms().contains("Vết xước cản trước"));
        ArgumentCaptor<JobTask> task = ArgumentCaptor.forClass(JobTask.class);
        verify(jobTaskRepository, times(2)).save(task.capture());
        JobTask requestedTask = task.getAllValues().stream()
                .filter(saved -> item.getId().equals(saved.getSourceRequestItemId()))
                .findFirst().orElseThrow();
        JobTask diagnosisTask = task.getAllValues().stream()
                .filter(saved -> saved.getSourceRequestItemId() == null)
                .findFirst().orElseThrow();
        assertEquals("DIAGNOSIS", requestedTask.getTaskType());
        assertNull(requestedTask.getOperationCode());
        assertEquals("PENDING_APPROVAL", requestedTask.getApprovalStatus());
        assertEquals("RECEPTION_REQUEST", requestedTask.getSourceType());
        assertEquals("DIAGNOSIS", diagnosisTask.getTaskType());
        assertEquals("NOT_REQUIRED", diagnosisTask.getApprovalStatus());
        assertEquals(java.math.BigDecimal.ZERO, diagnosisTask.getHourlyRate());
    }

    @Test
    void createFromReceptionResolvesAdvisorAndHandoffFromJwtUsernameClaim() {
        UUID receptionId = UUID.randomUUID();
        Reception reception = new Reception();
        reception.setId(receptionId);
        reception.setStatus("RECEIVED");
        reception.setVin("RL4BZ3CDX00000001");
        reception.setCustomerId(UUID.randomUUID());
        reception.setCreatedBy(UUID.randomUUID().toString());
        reception.setPreliminarySymptoms("Phanh phát tiếng kêu");
        reception.setPreliminaryFindings("Cần kiểm tra hệ thống phanh");
        when(customerVehicleRepository.existsById(reception.getVin())).thenReturn(true);
        when(receptionRepository.findByIdForUpdate(receptionId)).thenReturn(Optional.of(reception));
        when(serviceRequestItemRepository.findByReceptionIdOrderByCreatedAtAscIdAsc(receptionId))
                .thenReturn(List.of());
        UUID advisorId = UUID.randomUUID();
        UUID foremanId = UUID.randomUUID();
        when(workshopPersonnelRepository.findByLoginUsernameAndRoleCodeAndActiveTrue(
                "service.advisor", "SERVICE_ADVISOR"))
                .thenReturn(Optional.of(personnel(advisorId, "SERVICE_ADVISOR")));
        when(workshopPersonnelRepository.findByLoginUsernameAndActiveTrue("service.advisor"))
                .thenReturn(Optional.of(personnel(advisorId, "SERVICE_ADVISOR")));
        when(workshopPersonnelRepository.findFirstByRoleCodeAndActiveTrueOrderByIdAsc("FOREMAN_QC"))
                .thenReturn(Optional.of(personnel(foremanId, "FOREMAN_QC")));
        when(jobTaskRepository.save(any(JobTask.class))).thenAnswer(invocation -> invocation.getArgument(0));
        var authentication = jwtAuthentication("service.advisor", "ROLE_SERVICE_ADVISOR");

        var result = jobCardService.createFromReception(receptionId, null, authentication);

        assertEquals(advisorId, result.jobCard().getServiceAdvisorId());
        assertEquals(advisorId, result.jobCard().getHandedOffBy());
        assertEquals(foremanId, result.jobCard().getForemanId());
        verify(statusHistoryRepository).save(any(JobCardStatusHistory.class));
        verify(changeLogRepository, org.mockito.Mockito.atLeastOnce()).save(any());
    }

    @Test
    void createFromReceptionExpandsMaintenancePackageUsingCatalogPricing() {
        UUID packageId = UUID.randomUUID();
        UUID operationId = UUID.randomUUID();
        MaintenancePackage maintenancePackage = new MaintenancePackage();
        maintenancePackage.setId(packageId);
        when(maintenancePackageRepository.findByCodeIgnoreCaseAndActiveTrue("MAINT-10000"))
                .thenReturn(Optional.of(maintenancePackage));
        MaintenancePackageOperation link = new MaintenancePackageOperation();
        link.setOperationId(operationId);
        when(maintenancePackageOperationRepository
                .findByMaintenancePackageIdOrderBySortOrderAscOperationIdAsc(packageId))
                .thenReturn(List.of(link));
        ServiceOperation operation = serviceOperation(operationId, "OIL_CHANGE");
        when(serviceOperationRepository.findAllById(List.of(operationId))).thenReturn(List.of(operation));

        JobTask task = createReceptionTask("MAINTENANCE_PACKAGE", "MAINT-10000");

        assertEquals("OIL_CHANGE", task.getOperationCode());
        assertEquals("NOT_REQUIRED", task.getApprovalStatus());
        assertEquals("IN_PACKAGE", task.getApprovalOrigin());
        assertEquals("Thay dầu động cơ", task.getTaskName());
        assertEquals(new java.math.BigDecimal("0.50"), task.getStandardLaborHours());
        assertEquals(new java.math.BigDecimal("350000.00"), task.getHourlyRate());
    }

    @Test
    void createFromReceptionKeepsOperationCodeForOperationItems() {
        ServiceOperation operation = serviceOperation(UUID.randomUUID(), "BRAKE-INSPECTION");
        when(serviceOperationRepository.findByOperationCodeAndActiveTrue("BRAKE-INSPECTION"))
                .thenReturn(Optional.of(operation));

        JobTask task = createReceptionTask("OPERATION", "BRAKE-INSPECTION", "IN_PACKAGE");

        assertEquals("BRAKE-INSPECTION", task.getOperationCode());
        assertEquals("Thay dầu động cơ", task.getTaskName());
        assertEquals(new java.math.BigDecimal("350000.00"), task.getHourlyRate());
        assertEquals("NOT_REQUIRED", task.getApprovalStatus());
        assertEquals("IN_PACKAGE", task.getApprovalOrigin());
    }

    @Test
    void createFromReceptionResolvesRepairItemWithItemCodePreferringVehicleModel() {
        ServiceOperation generic = serviceOperation(
                "FRONT_BRAKE_PAD_REPLACEMENT", "Thay má phanh trước", null, "1.00", "350000.00");
        ServiceOperation viosSpecific = serviceOperation(
                "FRONT_BRAKE_PAD_REPLACEMENT", "Thay má phanh trước", "VIOS", "1.20", "400000.00");
        when(serviceOperationRepository.findActiveOperationsForModel("VIOS"))
                .thenReturn(List.of(generic, viosSpecific));

        JobTask task = createReceptionTask(
                "REPAIR", "  front_brake_pad_replacement ", "Thay má phanh trước", null, "VIOS");

        assertEquals("FRONT_BRAKE_PAD_REPLACEMENT", task.getOperationCode());
        assertEquals("Thay má phanh trước", task.getTaskName());
        assertEquals(new java.math.BigDecimal("1.20"), task.getStandardLaborHours());
        assertEquals(new java.math.BigDecimal("400000.00"), task.getHourlyRate());
    }

    @Test
    void createFromReceptionResolvesDiagnosticItemWithItemCodeFallingBackToGenericModel() {
        ServiceOperation generic = serviceOperation(
                "BRAKE_INSPECTION", "Kiểm tra hệ thống phanh", null, "0.50", "350000.00");
        when(serviceOperationRepository.findActiveOperationsForModel("CAMRY"))
                .thenReturn(List.of(generic));

        JobTask task = createReceptionTask(
                "DIAGNOSTIC", "BRAKE_INSPECTION", "Kiểm tra phanh phát tiếng kêu", null, "CAMRY");

        assertEquals("BRAKE_INSPECTION", task.getOperationCode());
        assertEquals("Kiểm tra phanh phát tiếng kêu", task.getTaskName());
        assertEquals(new java.math.BigDecimal("0.50"), task.getStandardLaborHours());
        assertEquals(new java.math.BigDecimal("350000.00"), task.getHourlyRate());
    }

    @Test
    void createFromReceptionResolvesRepairItemWithoutItemCodeForCabinAirFilterByNormalizedName() {
        ServiceOperation cabinFilter = serviceOperation(
                "CABIN_AIR_FILTER_REPLACEMENT", "Thay lọc gió điều hoà", null, "0.30", "350000.00");
        ServiceOperation brakePad = serviceOperation(
                "FRONT_BRAKE_PAD_REPLACEMENT", "Thay má phanh trước", null, "1.00", "350000.00");
        when(serviceOperationRepository.findActiveOperationsForModel("VIOS"))
                .thenReturn(List.of(cabinFilter, brakePad));

        JobTask task = createReceptionTask(
                "REPAIR", null, "  Thay   lọc gió   điều hòa  ", null, "VIOS");

        assertEquals("CABIN_AIR_FILTER_REPLACEMENT", task.getOperationCode());
        assertEquals("  Thay   lọc gió   điều hòa  ", task.getTaskName());
        assertEquals(new java.math.BigDecimal("0.30"), task.getStandardLaborHours());
        assertEquals(new java.math.BigDecimal("350000.00"), task.getHourlyRate());
    }

    @Test
    void createFromReceptionResolvesRepairItemWithBlankItemCodeForFrontBrakePadByNormalizedName() {
        ServiceOperation cabinFilter = serviceOperation(
                "CABIN_AIR_FILTER_REPLACEMENT", "Thay lọc gió điều hoà", null, "0.30", "350000.00");
        ServiceOperation brakePad = serviceOperation(
                "FRONT_BRAKE_PAD_REPLACEMENT", "Thay má phanh trước", null, "1.00", "350000.00");
        when(serviceOperationRepository.findActiveGenericOperations())
                .thenReturn(List.of(cabinFilter, brakePad));

        JobTask task = createReceptionTask(
                "REPAIR", "   ", "THAY  MA  PHANH  TRUOC", null, null);

        assertEquals("FRONT_BRAKE_PAD_REPLACEMENT", task.getOperationCode());
        assertEquals(new java.math.BigDecimal("1.00"), task.getStandardLaborHours());
        assertEquals(new java.math.BigDecimal("350000.00"), task.getHourlyRate());
    }

    @Test
    void createFromReceptionPrefersUniqueModelSpecificMatchByNameOverGeneric() {
        ServiceOperation generic = serviceOperation(
                "AC_INSPECTION", "Kiểm tra hệ thống điều hòa", null, "0.30", "350000.00");
        ServiceOperation vios = serviceOperation(
                "VIOS_AIR_CONDITIONING_INSPECTION", "Kiểm tra hệ thống điều hoà", "VIOS", "0.40", "380000.00");
        when(serviceOperationRepository.findActiveOperationsForModel("VIOS"))
                .thenReturn(List.of(generic, vios));

        JobTask task = createReceptionTask(
                "DIAGNOSTIC", null, "Kiểm tra hệ thống điều hòa", null, "VIOS");

        assertEquals("VIOS_AIR_CONDITIONING_INSPECTION", task.getOperationCode());
        assertEquals(new java.math.BigDecimal("0.40"), task.getStandardLaborHours());
        assertEquals(new java.math.BigDecimal("380000.00"), task.getHourlyRate());
    }

    @Test
    void createFromReceptionKeepsZeroPricingWhenNameHasNoExactMatch() {
        ServiceOperation brakePad = serviceOperation(
                "FRONT_BRAKE_PAD_REPLACEMENT", "Thay má phanh trước", null, "1.00", "350000.00");
        when(serviceOperationRepository.findActiveOperationsForModel("VIOS"))
                .thenReturn(List.of(brakePad));

        JobTask task = createReceptionTask(
                "REPAIR", null, "Thay má phanh", null, "VIOS");

        assertNull(task.getOperationCode());
        assertEquals(java.math.BigDecimal.ZERO, task.getStandardLaborHours());
        assertEquals(java.math.BigDecimal.ZERO, task.getHourlyRate());
    }

    @Test
    void createFromReceptionKeepsZeroPricingWhenNameMatchesMultipleOperationsAmbiguously() {
        ServiceOperation first = serviceOperation(
                "BRAKE_INSPECTION_A", "Kiểm tra hệ thống phanh", null, "0.50", "350000.00");
        ServiceOperation second = serviceOperation(
                "BRAKE_INSPECTION_B", "Kiểm   tra hệ thống phanh", null, "0.70", "380000.00");
        when(serviceOperationRepository.findActiveOperationsForModel("VIOS"))
                .thenReturn(List.of(first, second));

        JobTask task = createReceptionTask(
                "DIAGNOSTIC", null, "Kiem tra he thong phanh", null, "VIOS");

        assertNull(task.getOperationCode());
        assertEquals(java.math.BigDecimal.ZERO, task.getStandardLaborHours());
        assertEquals(java.math.BigDecimal.ZERO, task.getHourlyRate());
    }

    private JobTask createReceptionTask(String itemType, String itemCode) {
        return createReceptionTask(itemType, itemCode, null);
    }

    private JobTask createReceptionTask(String itemType, String itemCode, String approvalOrigin) {
        return createReceptionTask(itemType, itemCode, "Reception item test", approvalOrigin, null);
    }

    private JobTask createReceptionTask(
            String itemType, String itemCode, String nameSnapshot, String approvalOrigin, String vehicleModelCode) {
        UUID receptionId = UUID.randomUUID();
        Reception reception = new Reception();
        reception.setId(receptionId);
        reception.setStatus("RECEIVED");
        reception.setVin("RL4BZ3CDX00000001");
        reception.setCustomerId(UUID.randomUUID());
        reception.setCreatedBy("service.advisor");
        reception.setOdometerAtReception(12000);
        reception.setFuelLevel("HALF");
        UUID appointmentId = UUID.randomUUID();
        reception.setAppointmentId(appointmentId);
        Appointment appointment = new Appointment();
        appointment.setServiceType("PERIODIC_MAINTENANCE");
        when(appointmentRepository.findById(appointmentId)).thenReturn(Optional.of(appointment));

        if (vehicleModelCode != null) {
            com.mekong.workshop.entity.CustomerVehicle vehicle = new com.mekong.workshop.entity.CustomerVehicle();
            vehicle.setVin(reception.getVin());
            vehicle.setModelCode(vehicleModelCode);
            when(customerVehicleRepository.findById(reception.getVin())).thenReturn(Optional.of(vehicle));
        }

        ServiceRequestItem item = new ServiceRequestItem();
        item.setId(UUID.randomUUID());
        item.setItemType(itemType);
        item.setItemCode(itemCode);
        item.setNameSnapshot(nameSnapshot);
        item.setApprovalStatus("ACCEPTED");
        item.setApprovalOrigin(approvalOrigin);

        when(receptionRepository.findByIdForUpdate(receptionId)).thenReturn(Optional.of(reception));
        when(serviceRequestItemRepository.findByReceptionIdOrderByCreatedAtAscIdAsc(receptionId))
                .thenReturn(List.of(item));
        when(customerVehicleRepository.existsById(reception.getVin())).thenReturn(true);
        when(workshopPersonnelRepository.findByLoginUsernameAndRoleCodeAndActiveTrue(
                "service.advisor", "SERVICE_ADVISOR"))
                .thenReturn(Optional.of(personnel(UUID.randomUUID(), "SERVICE_ADVISOR")));
        when(workshopPersonnelRepository.findFirstByRoleCodeAndActiveTrueOrderByIdAsc("FOREMAN_QC"))
                .thenReturn(Optional.of(personnel(UUID.randomUUID(), "FOREMAN_QC")));
        when(jobTaskRepository.save(any(JobTask.class))).thenAnswer(invocation -> invocation.getArgument(0));
        jobCardService.setRecallDependencies(recallCampaignRepository, recallCampaignVinRepository, jobTaskRepository);

        jobCardService.createFromReception(receptionId, null, "service.advisor");

        ArgumentCaptor<JobTask> task = ArgumentCaptor.forClass(JobTask.class);
        verify(jobTaskRepository, times(1)).save(task.capture());
        return task.getValue();
    }

    private ServiceOperation serviceOperation(UUID id, String code) {
        ServiceOperation operation = new ServiceOperation();
        operation.setId(id);
        operation.setOperationCode(code);
        operation.setName("Thay dầu động cơ");
        operation.setStandardLaborHours(new java.math.BigDecimal("0.50"));
        operation.setDefaultHourlyRate(new java.math.BigDecimal("350000.00"));
        return operation;
    }

    private ServiceOperation serviceOperation(
            String code, String name, String model, String hours, String rate) {
        ServiceOperation operation = new ServiceOperation();
        operation.setId(UUID.randomUUID());
        operation.setOperationCode(code);
        operation.setName(name);
        operation.setModel(model);
        operation.setStandardLaborHours(new java.math.BigDecimal(hours));
        operation.setDefaultHourlyRate(new java.math.BigDecimal(rate));
        operation.setActive(true);
        return operation;
    }

    @Test
    void receptionJobCardCreationRejectsUnreceivedReception() {
        UUID receptionId = UUID.randomUUID();
        Reception reception = new Reception();
        reception.setId(receptionId);
        reception.setStatus("CHECKING");
        when(receptionRepository.findByIdForUpdate(receptionId)).thenReturn(Optional.of(reception));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> jobCardService.createFromReception(receptionId, null, "advisor"));

        assertEquals("RECEPTION_NOT_RECEIVED", exception.getCode());
        verify(jobCardRepository, never()).save(any());
    }

    @Test
    void receptionJobCardCreationRejectsAnExistingOpenJobCard() {
        UUID receptionId = UUID.randomUUID();
        Reception reception = new Reception();
        reception.setId(receptionId);
        reception.setStatus("RECEIVED");
        JobCard existing = new JobCard();
        existing.setId(UUID.randomUUID());
        existing.setJobCardNumber("JC-EXISTING");
        existing.setReceptionId(receptionId);
        existing.setVin("RL4BZ3CDX00000001");
        existing.setStatus("INTAKE");
        when(receptionRepository.findByIdForUpdate(receptionId)).thenReturn(Optional.of(reception));
        when(jobCardRepository.findFirstByReceptionIdAndStatusNotInOrderByCreatedAtDesc(
                receptionId, List.of("COMPLETED", "CLOSED", "CANCELLED", "INSPECTION_COMPLETED")))
                .thenReturn(Optional.of(existing));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> jobCardService.createFromReception(receptionId, null, "service.advisor"));

        assertEquals(HttpStatus.CONFLICT, exception.getStatus());
        assertEquals("OPEN_JOB_CARD_EXISTS", exception.getCode());
        verify(jobCardRepository, never()).save(any());
    }

    @Test
    void directJobCardCreationRejectsAnotherOpenJobCardForVinWithDetails() {
        JobCard existing = jobCard(UUID.randomUUID(), "IN_PROGRESS");
        existing.setVin("RL4BZ3CDX00000001");
        existing.setJobCardNumber("JC-OPEN-001");
        when(customerVehicleRepository.existsById(existing.getVin())).thenReturn(true);
        when(jobCardRepository.findFirstByVinAndStatusNotInOrderByCreatedAtDesc(
                existing.getVin(), List.of("COMPLETED", "CLOSED", "CANCELLED", "INSPECTION_COMPLETED")))
                .thenReturn(Optional.of(existing));
        JobCard duplicate = new JobCard();
        duplicate.setVin(existing.getVin());

        BusinessException exception = assertThrows(BusinessException.class,
                () -> jobCardService.create(duplicate, "advisor"));

        assertEquals(HttpStatus.CONFLICT, exception.getStatus());
        assertEquals("OPEN_JOB_CARD_EXISTS", exception.getCode());
        assertEquals(existing.getId(), exception.getDetails().get("jobCardId"));
        verify(jobCardRepository, never()).save(any());
    }

    @Test
    void appointmentIntakeRequiresArrivedAndDoesNotMutateAppointmentState() {
        jobCardService.setWorkshopPersonnelRepository(workshopPersonnelRepository);
        UUID appointmentId = UUID.randomUUID();
        UUID ownerId = UUID.randomUUID();
        UUID advisorId = UUID.randomUUID();
        UUID foremanId = UUID.randomUUID();
        Appointment appointment = new Appointment();
        appointment.setId(appointmentId);
        appointment.setCustomerId(ownerId);
        appointment.setVin("RL4BZ3CDX00000001");
        appointment.setServiceType("RECALL");
        appointment.setStatus("ARRIVED");
        appointment.setNote("[CHỈ KIỂM TRA]");
        WorkshopPersonnel advisor = personnel(advisorId, "SERVICE_ADVISOR");
        WorkshopPersonnel foreman = personnel(foremanId, "FOREMAN_QC");
        UUID campaignId = UUID.randomUUID();
        RecallCampaignEntity campaign = new RecallCampaignEntity();
        campaign.setId(campaignId);
        campaign.setStatus("ACTIVE");
        campaign.setDefaultTaskName("Recall repair");
        RecallCampaignVin campaignVin = new RecallCampaignVin();
        campaignVin.setId(UUID.randomUUID());
        campaignVin.setCampaignId(campaignId);
        campaignVin.setVin(appointment.getVin());
        campaignVin.setCompletionStatus("NOT_STARTED");
        when(appointmentRepository.findByIdForUpdate(appointmentId)).thenReturn(Optional.of(appointment));
        when(workshopPersonnelRepository.findByLoginUsernameAndRoleCodeAndActiveTrue(
                "service.advisor", "SERVICE_ADVISOR")).thenReturn(Optional.of(advisor));
        when(workshopPersonnelRepository.findByIdAndRoleCodeAndActiveTrue(foremanId, "FOREMAN_QC"))
                .thenReturn(Optional.of(foreman));
        when(recallCampaignRepository.findByStatus("ACTIVE")).thenReturn(List.of(campaign));
        when(recallCampaignVinRepository.findByVinAndResolvedFalseAndCampaignIdIn(
                appointment.getVin(), List.of(campaignId))).thenReturn(List.of(campaignVin));
        when(recallCampaignRepository.findById(campaignId)).thenReturn(Optional.of(campaign));
        when(customerVehicleRepository.existsById(appointment.getVin())).thenReturn(true);
        JobCard supplied = new JobCard();
        supplied.setCustomerId(UUID.randomUUID());
        supplied.setVin("CLIENT-VIN-IGNORED");
        supplied.setServiceType("GENERAL_REPAIR");
        supplied.setServiceAdvisorId(UUID.randomUUID());
        supplied.setForemanId(foremanId);
        supplied.setFuelLevel("HALF");
        supplied.setIntakeOdometer(1000);
        supplied.setInitialSymptoms("Brake check");
        when(jobCardRepository.save(any(JobCard.class))).thenAnswer(invocation -> invocation.getArgument(0));

        var result = jobCardService.createFromAppointmentResult(appointmentId, supplied, "advisor");

        assertEquals(true, result.created());
        assertEquals(ownerId, result.jobCard().getCustomerId());
        assertEquals(appointment.getVin(), result.jobCard().getVin());
        assertEquals("RECALL_SERVICE", result.jobCard().getServiceType());
        assertEquals(advisorId, result.jobCard().getServiceAdvisorId());
        assertEquals("INTAKE", result.jobCard().getStatus());
        assertTrue(result.jobCard().getHandedOffAt() != null);
        assertEquals(advisorId, result.jobCard().getHandedOffBy());
        assertEquals("Brake check\nYêu cầu khách khi đặt lịch: [CHỈ KIỂM TRA]",
                result.jobCard().getInitialSymptoms());
        assertEquals("ARRIVED", appointment.getStatus());
        org.junit.jupiter.api.Assertions.assertNull(appointment.getCheckedInAt());
        verify(appointmentRepository, never()).save(any());
    }

    @Test
    void appointmentIntakeIsIdempotentWhenJobCardAlreadyExists() {
        UUID appointmentId = UUID.randomUUID();
        Appointment appointment = new Appointment();
        appointment.setId(appointmentId);
        JobCard existing = jobCard(UUID.randomUUID(), "INTAKE");
        when(appointmentRepository.findByIdForUpdate(appointmentId)).thenReturn(Optional.of(appointment));
        when(jobCardRepository.findByAppointmentId(appointmentId)).thenReturn(Optional.of(existing));

        var result = jobCardService.createFromAppointmentResult(appointmentId, new JobCard(), "advisor");

        assertEquals(false, result.created());
        assertSame(existing, result.jobCard());
        verify(jobCardRepository, never()).save(any());
        verify(appointmentRepository, never()).save(any());
    }

    @Test
    void appointmentIntakeRejectsInvalidFuelLevel() {
        UUID appointmentId = UUID.randomUUID();
        Appointment appointment = new Appointment();
        appointment.setId(appointmentId);
        appointment.setStatus("ARRIVED");
        when(appointmentRepository.findByIdForUpdate(appointmentId)).thenReturn(Optional.of(appointment));
        when(jobCardRepository.findByAppointmentId(appointmentId)).thenReturn(Optional.empty());
        JobCard supplied = new JobCard();
        supplied.setFuelLevel("ALMOST_FULL");

        BusinessException exception = assertThrows(BusinessException.class,
                () -> jobCardService.createFromAppointmentResult(appointmentId, supplied, "advisor"));

        assertEquals("INVALID_FUEL_LEVEL", exception.getCode());
        verify(jobCardRepository, never()).save(any());
    }

    private WorkshopPersonnel personnel(UUID id, String roleCode) {
        WorkshopPersonnel personnel = new WorkshopPersonnel();
        personnel.setId(id);
        personnel.setRoleCode(roleCode);
        personnel.setActive(true);
        return personnel;
    }

    @Test
    void customerCannotReadAnotherCustomersJobCard() {
        UUID jobCardId = UUID.randomUUID();
        JobCard jobCard = new JobCard();
        jobCard.setCustomerId(UUID.randomUUID());
        when(jobCardRepository.findById(jobCardId)).thenReturn(Optional.of(jobCard));

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> jobCardService.get(jobCardId, UUID.randomUUID()));

        assertEquals(HttpStatus.NOT_FOUND, exception.getStatusCode());
    }

    @Test
    void customerCanReadTheirOwnJobCard() {
        UUID jobCardId = UUID.randomUUID();
        UUID customerId = UUID.randomUUID();
        JobCard jobCard = new JobCard();
        jobCard.setCustomerId(customerId);
        when(jobCardRepository.findById(jobCardId)).thenReturn(Optional.of(jobCard));

        assertSame(jobCard, jobCardService.get(jobCardId, customerId));
        verify(jobCardRepository).findById(jobCardId);
    }

    @Test
    void createRecordsInitialStatusAndActor() {
        UUID jobCardId = UUID.randomUUID();
        JobCard jobCard = jobCard(jobCardId, "INTAKE");
        jobCard.setVin("RL4BZ3CDX00000001");
        when(customerVehicleRepository.existsById(jobCard.getVin())).thenReturn(true);
        when(jobCardRepository.save(jobCard)).thenReturn(jobCard);

        jobCardService.create(jobCard, "advisor");

        ArgumentCaptor<JobCardStatusHistory> historyCaptor =
                ArgumentCaptor.forClass(JobCardStatusHistory.class);
        verify(statusHistoryRepository).save(historyCaptor.capture());
        assertEquals(jobCardId, historyCaptor.getValue().getJobCardId());
        assertEquals("INTAKE", historyCaptor.getValue().getStatus());
        assertEquals("advisor", historyCaptor.getValue().getChangedBy());
    }

    @Test
    void statusUpdateWritesHistoryOnlyForActualTransition() {
        UUID jobCardId = UUID.randomUUID();
        JobCard jobCard = jobCard(jobCardId, "INTAKE");
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(jobCard));
        when(jobCardRepository.save(jobCard)).thenReturn(jobCard);

        jobCardService.updateStatus(jobCardId, "QUOTED", "advisor");
        jobCardService.updateStatus(jobCardId, "QUOTED", "advisor");

        ArgumentCaptor<JobCardStatusHistory> historyCaptor =
                ArgumentCaptor.forClass(JobCardStatusHistory.class);
        verify(statusHistoryRepository, times(1)).save(historyCaptor.capture());
        assertEquals("QUOTED", historyCaptor.getValue().getStatus());
        assertEquals("advisor", historyCaptor.getValue().getChangedBy());
    }

    @Test
    void generalRepairCannotBeQuotedBeforeDiagnosisResultIsRecorded() {
        UUID jobCardId = UUID.randomUUID();
        JobCard card = jobCard(jobCardId, "INTAKE");
        card.setServiceType("GENERAL_REPAIR");
        JobTask cancelledDiagnosis = new JobTask();
        cancelledDiagnosis.setTaskType("DIAGNOSIS");
        cancelledDiagnosis.setStatus("CANCELLED");
        cancelledDiagnosis.setNotes("Old cancelled result");
        JobTask diagnosis = new JobTask();
        diagnosis.setTaskType("DIAGNOSIS");
        diagnosis.setStatus("PENDING");
        diagnosis.setNotes(null);
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(cancelledDiagnosis, diagnosis));
        when(jobCardRepository.save(card)).thenReturn(card);

        BusinessException exception = assertThrows(BusinessException.class,
                () -> jobCardService.updateStatus(jobCardId, "QUOTED", "advisor"));

        assertEquals("INSPECTION_RESULT_REQUIRED", exception.getCode());
        diagnosis.setStatus("FINISHED");
        diagnosis.setNotes("Đã kiểm tra, cần thay má phanh");

        jobCardService.updateStatus(jobCardId, "QUOTED", "advisor");

        assertEquals("QUOTED", card.getStatus());
        verify(jobCardRepository).save(card);
    }

    @Test
    void generalRepairWithOnlyCancelledDiagnosisCannotBeQuoted() {
        UUID jobCardId = UUID.randomUUID();
        JobCard card = jobCard(jobCardId, "INTAKE");
        card.setServiceType("GENERAL_REPAIR");
        JobTask cancelledDiagnosis = new JobTask();
        cancelledDiagnosis.setTaskType("DIAGNOSIS");
        cancelledDiagnosis.setStatus("CANCELLED");
        cancelledDiagnosis.setNotes("Completed before cancellation");
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(cancelledDiagnosis));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> jobCardService.updateStatus(jobCardId, "QUOTED", "advisor"));

        assertEquals("INSPECTION_DIAGNOSIS_TASKS_EMPTY", exception.getCode());
        assertEquals(HttpStatus.CONFLICT, exception.getStatus());
        verify(jobCardRepository, never()).save(card);
    }

    @Test
    void cannotMoveToQcPendingWhileAnyTaskIsUnfinished() {
        UUID jobCardId = UUID.randomUUID();
        JobCard jobCard = jobCard(jobCardId, "IN_PROGRESS");
        JobTask unfinishedTask = new JobTask();
        unfinishedTask.setStatus("PAUSED");
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(jobCard));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(unfinishedTask));
        jobCardService.setRecallDependencies(recallCampaignRepository, recallCampaignVinRepository, jobTaskRepository);

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> jobCardService.updateStatus(jobCardId, "QC_PENDING", "foreman"));

        assertEquals(HttpStatus.CONFLICT, exception.getStatusCode());
        assertEquals("JOB_CARD_INVALID_STATE", ((BusinessException) exception).getCode());
        assertEquals("Không thể chuyển sang QC_PENDING khi còn hạng mục chưa hoàn thành.", exception.getReason());
        verify(jobCardRepository, never()).save(jobCard);
        verifyNoInteractions(messagingTemplate);
    }

    @Test
    void cannotMoveToQcPendingWithoutTasks() {
        UUID jobCardId = UUID.randomUUID();
        JobCard jobCard = jobCard(jobCardId, "IN_PROGRESS");
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(jobCard));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of());
        jobCardService.setRecallDependencies(recallCampaignRepository, recallCampaignVinRepository, jobTaskRepository);

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> jobCardService.updateStatus(jobCardId, "QC_PENDING", "foreman"));

        assertEquals(HttpStatus.CONFLICT, exception.getStatusCode());
        assertEquals("JOB_CARD_INVALID_STATE", ((BusinessException) exception).getCode());
        verify(jobCardRepository, never()).save(jobCard);
    }

    @Test
    void firstInProgressTaskAdvancesIntakeAndCustomerApprovedCards() {
        for (String initialStatus : List.of("INTAKE", "CUSTOMER_APPROVED")) {
            UUID cardId = UUID.randomUUID();
            JobCard card = jobCard(cardId, initialStatus);
            JobTask task = new JobTask();
            task.setJobCardId(cardId);
            task.setStatus("IN_PROGRESS");
            when(jobCardRepository.findByIdForUpdate(cardId)).thenReturn(Optional.of(card));
            when(jobCardRepository.save(card)).thenReturn(card);
            when(jobTaskRepository.findByJobCardId(cardId)).thenReturn(List.of(task));
            when(serviceQuotationRepository.findByJobCardId(cardId))
                    .thenReturn(List.of(approvedQuotation(cardId)));

            jobCardService.advanceStatusFromTaskProgress(cardId, "technician");

            assertEquals("IN_PROGRESS", card.getStatus());
            assertTrue(card.getStartTime() != null);
        }
        verify(statusHistoryRepository, times(2)).save(org.mockito.ArgumentMatchers.argThat(
                history -> "IN_PROGRESS".equals(history.getStatus())
                        && "technician".equals(history.getChangedBy())));
    }

    @Test
    void finishingLastNonCancelledTaskAdvancesCustomerApprovedCardToQcPending() {
        UUID cardId = UUID.randomUUID();
        JobCard card = jobCard(cardId, "CUSTOMER_APPROVED");
        JobTask finishedTask = new JobTask();
        finishedTask.setId(UUID.randomUUID());
        finishedTask.setJobCardId(cardId);
        finishedTask.setStatus("FINISHED");
        JobTask cancelledTask = new JobTask();
        cancelledTask.setJobCardId(cardId);
        cancelledTask.setStatus("CANCELLED");
        when(jobCardRepository.findByIdForUpdate(cardId)).thenReturn(Optional.of(card));
        when(jobCardRepository.save(card)).thenReturn(card);
        when(jobTaskRepository.findByJobCardId(cardId)).thenReturn(List.of(finishedTask, cancelledTask));
        when(serviceQuotationRepository.findByJobCardId(cardId))
                .thenReturn(List.of(approvedQuotation(cardId)));

        jobCardService.advanceStatusFromTaskProgress(cardId, "technician");

        assertEquals("QC_PENDING", card.getStatus());
        verify(statusHistoryRepository).save(org.mockito.ArgumentMatchers.argThat(
                history -> "QC_PENDING".equals(history.getStatus())));
        verify(messagingTemplate).convertAndSend(
                eq("/topic/service-progress"), any(com.mekong.workshop.dto.ServiceProgressEvent.class));
    }

    @Test
    void inspectionDiagnosisStartsInspectingAndNeverAutoAdvancesToQcPending() {
        UUID cardId = UUID.randomUUID();
        JobCard card = jobCard(cardId, "INTAKE");
        card.setInspectionPackageCode("GENERAL");
        JobTask diagnosis = new JobTask();
        diagnosis.setJobCardId(cardId);
        diagnosis.setTaskType("DIAGNOSIS");
        diagnosis.setStatus("IN_PROGRESS");
        when(jobCardRepository.findByIdForUpdate(cardId)).thenReturn(Optional.of(card));
        when(jobCardRepository.save(card)).thenReturn(card);
        when(jobTaskRepository.findByJobCardId(cardId)).thenReturn(List.of(diagnosis));

        assertEquals("INSPECTING",
                jobCardService.advanceStatusFromTaskProgress(cardId, "tech", "DIAGNOSIS"));
        assertEquals("INSPECTING", card.getStatus());

        diagnosis.setStatus("FINISHED");
        assertEquals("INSPECTING",
                jobCardService.advanceStatusFromTaskProgress(cardId, "tech", "DIAGNOSIS"));
        verify(jobCardRepository, times(1)).save(card);
        verify(messagingTemplate, never()).convertAndSend(
                eq("/topic/service-progress"), any(com.mekong.workshop.dto.ServiceProgressEvent.class));
    }

    @Test
    void finishedTasksAllowQcPendingAndPublishAfterTheStatusIsPersisted() {
        UUID jobCardId = UUID.randomUUID();
        JobCard jobCard = jobCard(jobCardId, "IN_PROGRESS");
        JobTask finishedTask = new JobTask();
        finishedTask.setId(UUID.randomUUID());
        finishedTask.setJobCardId(jobCardId);
        finishedTask.setStatus("FINISHED");
        JobTask cancelledTask = new JobTask();
        cancelledTask.setJobCardId(jobCardId);
        cancelledTask.setStatus("CANCELLED");
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(jobCard));
        when(jobCardRepository.save(jobCard)).thenReturn(jobCard);
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(finishedTask, cancelledTask));
        when(serviceQuotationRepository.findByJobCardId(jobCardId))
                .thenReturn(List.of(approvedQuotation(jobCardId)));
        jobCardService.setRecallDependencies(recallCampaignRepository, recallCampaignVinRepository, jobTaskRepository);

        JobCard updated = jobCardService.updateStatus(jobCardId, "QC_PENDING", "foreman");

        assertEquals("QC_PENDING", updated.getStatus());
        verify(jobCardRepository).save(jobCard);
        verify(messagingTemplate).convertAndSend(
                eq("/topic/service-progress"), any(com.mekong.workshop.dto.ServiceProgressEvent.class));
    }

    @Test
    void qcPassedRequiresPassedInspectionAndPublishesQcStatus() {
        UUID jobCardId = UUID.randomUUID();
        JobCard jobCard = jobCard(jobCardId, "QC_PENDING");
        JobTask finishedTask = new JobTask();
        finishedTask.setId(UUID.randomUUID());
        finishedTask.setJobCardId(jobCardId);
        finishedTask.setStatus("FINISHED");
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(jobCard));
        when(qcInspectionRepository.findByJobCardIdOrderByInspectedAtDescIdDesc(jobCardId))
                .thenReturn(List.of(passedInspection(jobCardId)));
        when(jobCardRepository.save(jobCard)).thenReturn(jobCard);
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(finishedTask));
        when(serviceQuotationRepository.findByJobCardId(jobCardId))
                .thenReturn(List.of(approvedQuotation(jobCardId)));
        jobCardService.setRecallDependencies(recallCampaignRepository, recallCampaignVinRepository, jobTaskRepository);

        JobCard updated = jobCardService.updateStatus(jobCardId, "QC_PASSED", "foreman");

        assertEquals("QC_PASSED", updated.getStatus());
        verify(messagingTemplate).convertAndSend(
                eq("/topic/service-progress"), any(com.mekong.workshop.dto.ServiceProgressEvent.class));
    }

    @Test
    void failedQcReturnsJobCardToReworkAndAuditsTheFailureReason() {
        UUID jobCardId = UUID.randomUUID();
        JobCard jobCard = jobCard(jobCardId, "QC_PENDING");
        JobTask activeTask = new JobTask();
        activeTask.setId(UUID.randomUUID());
        activeTask.setJobCardId(jobCardId);
        activeTask.setStatus("FINISHED");
        when(jobCardRepository.save(jobCard)).thenReturn(jobCard);
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(activeTask));

        JobCard updated = jobCardService.markQcFailed(jobCard, "  Má phanh chưa đạt  ", "foreman");

        assertEquals("IN_PROGRESS", updated.getStatus());
        ArgumentCaptor<JobCardStatusHistory> historyCaptor =
                ArgumentCaptor.forClass(JobCardStatusHistory.class);
        verify(statusHistoryRepository).save(historyCaptor.capture());
        assertEquals("IN_PROGRESS", historyCaptor.getValue().getStatus());

        ArgumentCaptor<JobCardChangeLog> changeCaptor =
                ArgumentCaptor.forClass(JobCardChangeLog.class);
        verify(changeLogRepository).save(changeCaptor.capture());
        assertEquals("QC_FAILED_REWORK", changeCaptor.getValue().getActionType());
        assertEquals("QC_PENDING", changeCaptor.getValue().getOldValue());
        assertEquals("IN_PROGRESS", changeCaptor.getValue().getNewValue());
        assertEquals("Má phanh chưa đạt", changeCaptor.getValue().getReason());
        verify(messagingTemplate).convertAndSend(
                eq("/topic/service-progress"), any(com.mekong.workshop.dto.ServiceProgressEvent.class));
    }

    @Test
    void refusesQcPassedWhenTheLatestInspectionFailedEvenIfAnEarlierOnePassed() {
        UUID jobCardId = UUID.randomUUID();
        JobCard jobCard = jobCard(jobCardId, "QC_PENDING");
        QcInspection failedLatest = passedInspection(jobCardId);
        failedLatest.setResult("FAILED");
        QcInspection earlierPass = passedInspection(jobCardId);
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(jobCard));
        when(qcInspectionRepository.findByJobCardIdOrderByInspectedAtDescIdDesc(jobCardId))
                .thenReturn(List.of(failedLatest, earlierPass));

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> jobCardService.updateStatus(jobCardId, "QC_PASSED", "foreman"));

        assertEquals(HttpStatus.CONFLICT, exception.getStatusCode());
        verify(jobCardRepository, never()).save(jobCard);
    }

    @Test
    void cancelUpdatesStatusReasonAndWritesHistory() {
        UUID jobCardId = UUID.randomUUID();
        JobCard jobCard = jobCard(jobCardId, "IN_PROGRESS");
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(jobCard));
        when(jobCardRepository.save(jobCard)).thenReturn(jobCard);

        JobCard cancelled = jobCardService.cancel(jobCardId, "Khách yêu cầu hủy", "advisor");

        assertEquals("CANCELLED", cancelled.getStatus());
        assertEquals("Khách yêu cầu hủy", cancelled.getCancelledReason());
        ArgumentCaptor<JobCardStatusHistory> historyCaptor =
                ArgumentCaptor.forClass(JobCardStatusHistory.class);
        verify(statusHistoryRepository).save(historyCaptor.capture());
        assertEquals("CANCELLED", historyCaptor.getValue().getStatus());
        assertEquals("advisor", historyCaptor.getValue().getChangedBy());
    }

    @Test
    void updateDetailsPersistsFieldsAndLogsEachChange() {
        UUID jobCardId = UUID.randomUUID();
        UUID foremanId = UUID.randomUUID();
        JobCard jobCard = jobCard(jobCardId, "INTAKE");
        jobCard.setIntakeOdometer(10000);
        jobCard.setFuelLevel("QUARTER");
        jobCard.setInitialSymptoms("Engine noise");
        LocalDateTime promisedAt = LocalDateTime.of(2026, 12, 12, 16, 30);
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(jobCard));
        when(workshopPersonnelRepository.findByIdAndRoleCodeAndActiveTrue(foremanId, "FOREMAN_QC"))
                .thenReturn(Optional.of(personnel(foremanId, "FOREMAN_QC")));
        when(jobCardRepository.save(jobCard)).thenReturn(jobCard);

        JobCard updated = jobCardService.updateDetails(jobCardId,
                new com.mekong.workshop.dto.JobCardUpdateRequest(
                        foremanId, 12000, "HALF", "Brake vibration", null, promisedAt), "advisor");

        assertEquals(foremanId, updated.getForemanId());
        assertEquals(12000, updated.getIntakeOdometer());
        assertEquals("HALF", updated.getFuelLevel());
        assertEquals("Brake vibration", updated.getInitialSymptoms());
        assertEquals(promisedAt, updated.getPromisedAt());
        ArgumentCaptor<JobCardChangeLog> changes = ArgumentCaptor.forClass(JobCardChangeLog.class);
        verify(changeLogRepository, times(5)).save(changes.capture());
        assertTrue(changes.getAllValues().stream().allMatch(change -> "RO_UPDATED".equals(change.getActionType())));
        assertTrue(changes.getAllValues().stream().anyMatch(change -> "promised_at".equals(change.getFieldName())));
    }

    @Test
    void updateDetailsRejectsJobCardWaitingForPayment() {
        UUID jobCardId = UUID.randomUUID();
        JobCard jobCard = jobCard(jobCardId, "PAYMENT_PENDING");
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(jobCard));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> jobCardService.updateDetails(jobCardId,
                        new com.mekong.workshop.dto.JobCardUpdateRequest(
                                null, 12000, null, null), "advisor"));

        assertEquals(HttpStatus.CONFLICT, exception.getStatus());
        assertEquals("JOB_CARD_INVALID_STATE", exception.getCode());
        verify(jobCardRepository, never()).save(jobCard);
    }

    @Test
    void cancelCancelsActiveTasksAndReleasesTechnicianAndBay() {
        UUID jobCardId = UUID.randomUUID();
        UUID technicianId = UUID.randomUUID();
        JobCard jobCard = jobCard(jobCardId, "IN_PROGRESS");
        JobTask task = new JobTask();
        task.setId(UUID.randomUUID());
        task.setJobCardId(jobCardId);
        task.setStatus("PAUSED");
        task.setTechnicianId(technicianId);
        task.setBayId((short) 4);
        ServiceQuotation quotation = approvedQuotation(jobCardId);
        quotation.setCurrent(true);
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(jobCard));
        when(jobTaskRepository.findByJobCardIdForUpdate(jobCardId)).thenReturn(List.of(task));
        when(serviceQuotationRepository.findByJobCardIdForUpdate(jobCardId)).thenReturn(List.of(quotation));
        when(jobTaskRepository.save(task)).thenReturn(task);
        when(jobCardRepository.save(jobCard)).thenReturn(jobCard);

        jobCardService.cancel(jobCardId, "Customer requested cancellation", "advisor");

        assertEquals("CANCELLED", task.getStatus());
        assertEquals(null, task.getTechnicianId());
        assertEquals(null, task.getBayId());
        assertEquals(false, quotation.isCurrent());
        verify(jobTaskRepository).save(task);
        verify(serviceQuotationRepository).saveAll(List.of(quotation));
        verify(changeLogRepository, times(4)).save(any(JobCardChangeLog.class));
    }

    @Test
    void cancelReleasesApprovedQuotationBeforeSavingCancelledStatus() {
        UUID jobCardId = UUID.randomUUID();
        UUID quotationId = UUID.randomUUID();
        JobCard jobCard = jobCard(jobCardId, "CUSTOMER_APPROVED");
        ServiceQuotation quotation = approvedQuotation(jobCardId);
        quotation.setId(quotationId);
        quotation.setQuotationVersion(3);
        quotation.setPartsItems("[{\"partNumber\":\"PT-000001\",\"quantity\":2}]");
        quotation.setPartsReservedAt(java.time.LocalDateTime.of(2026, 12, 1, 10, 0));
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(jobCard));
        when(serviceQuotationRepository.findByJobCardIdForUpdate(jobCardId))
                .thenReturn(List.of(quotation));
        when(jobCardRepository.save(jobCard)).thenReturn(jobCard);

        jobCardService.cancel(jobCardId, "Customer cancelled", "advisor");

        org.mockito.InOrder order = org.mockito.Mockito.inOrder(partsClient, jobCardRepository);
        order.verify(partsClient).releaseParts(jobCardId, new PartsReleaseRequest(
                quotationId, 3, "JOB_CARD_CANCELLED", "Customer cancelled"));
        order.verify(jobCardRepository).save(jobCard);
        assertEquals(null, quotation.getPartsReservedAt());
        verify(serviceQuotationRepository).saveAll(List.of(quotation));
    }

    @Test
    void cancelKeepsReservationTimestampAndJobCardWhenPartsReleaseFails() {
        UUID jobCardId = UUID.randomUUID();
        JobCard jobCard = jobCard(jobCardId, "CUSTOMER_APPROVED");
        ServiceQuotation quotation = approvedQuotation(jobCardId);
        quotation.setPartsItems("[{\"partNumber\":\"PT-000001\",\"quantity\":2}]");
        quotation.setPartsReservedAt(java.time.LocalDateTime.of(2026, 12, 1, 10, 0));
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(jobCard));
        when(serviceQuotationRepository.findByJobCardIdForUpdate(jobCardId))
                .thenReturn(List.of(quotation));
        org.mockito.Mockito.doThrow(new IllegalStateException("Parts unavailable"))
                .when(partsClient).releaseParts(eq(jobCardId), any(PartsReleaseRequest.class));

        assertThrows(IllegalStateException.class,
                () -> jobCardService.cancel(jobCardId, "Customer cancelled", "advisor"));

        assertEquals(java.time.LocalDateTime.of(2026, 12, 1, 10, 0), quotation.getPartsReservedAt());
        verify(serviceQuotationRepository, never()).saveAndFlush(quotation);
        verify(jobCardRepository, never()).save(jobCard);
    }

    @Test
    void cancelRejectsCompletedJobCard() {
        UUID jobCardId = UUID.randomUUID();
        JobCard jobCard = jobCard(jobCardId, "COMPLETED");
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(jobCard));

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class, () -> jobCardService.cancel(jobCardId, "Duplicate", "advisor"));

        assertEquals(HttpStatus.CONFLICT, exception.getStatusCode());
        verify(jobCardRepository, never()).save(jobCard);
        verify(statusHistoryRepository, never()).save(org.mockito.ArgumentMatchers.any());
    }

    @Test
    void cancelledJobCardAllowsOpeningAnotherCardForTheSameVin() {
        UUID jobCardId = UUID.randomUUID();
        String vin = "RL4BZ3CDX00000001";
        JobCard existing = jobCard(jobCardId, "IN_PROGRESS");
        existing.setVin(vin);
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(existing));

        jobCardService.cancel(jobCardId, "Duplicate intake", "advisor");

        JobCard reopened = new JobCard();
        reopened.setVin(vin);
        reopened.setCustomerId(UUID.randomUUID());
        reopened.setServiceAdvisorId(UUID.randomUUID());
        reopened.setForemanId(UUID.randomUUID());
        reopened.setIntakeOdometer(12000);
        reopened.setFuelLevel("HALF");
        reopened.setInitialSymptoms("New work");
        when(customerVehicleRepository.existsById(vin)).thenReturn(true);
        JobCard created = jobCardService.create(reopened, "advisor");

        assertEquals("CANCELLED", existing.getStatus());
        assertEquals(vin, created.getVin());
        assertEquals("INTAKE", created.getStatus());
        verify(jobCardRepository).findFirstByVinAndStatusNotInOrderByCreatedAtDesc(
                vin, List.of("COMPLETED", "CLOSED", "CANCELLED", "INSPECTION_COMPLETED"));
    }

    @Test
    void handoverCompletesPaymentPendingJobCardAndWritesHistory() {
        UUID jobCardId = UUID.randomUUID();
        JobCard jobCard = jobCard(jobCardId, "PAYMENT_PENDING");
        jobCard.setBillingMode("WARRANTY_ONLY");
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(policyTask(jobCardId, "WARRANTY")));
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(jobCard));
        when(jobCardRepository.save(jobCard)).thenReturn(jobCard);

        JobCard completed = jobCardService.handover(jobCardId, "advisor");

        assertEquals("COMPLETED", completed.getStatus());
        ArgumentCaptor<JobCardStatusHistory> historyCaptor =
                ArgumentCaptor.forClass(JobCardStatusHistory.class);
        verify(statusHistoryRepository).save(historyCaptor.capture());
        assertEquals("COMPLETED", historyCaptor.getValue().getStatus());
        assertEquals("advisor", historyCaptor.getValue().getChangedBy());
        verify(financePaymentVerifier, never()).requirePaid(anyString(), eq(jobCardId), any());
    }

    @Test
    void mixedBillingHandoverVerifiesCustomerApprovedInvoice() {
        UUID jobCardId = UUID.randomUUID();
        JobCard card = jobCard(jobCardId, "PAYMENT_PENDING");
        card.setBillingMode("MIXED");
        JobTask policyTask = policyTask(jobCardId, "WARRANTY");
        JobTask customerTask = policyTask(jobCardId, "CUSTOMER");
        customerTask.setApprovalStatus("APPROVED");
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(policyTask, customerTask));
        when(serviceQuotationRepository.findByJobCardId(jobCardId))
                .thenReturn(List.of(approvedQuotation(jobCardId)));
        when(jobCardRepository.save(card)).thenReturn(card);

        JobCard completed = jobCardService.handover(jobCardId, "cashier");

        assertEquals("COMPLETED", completed.getStatus());
        verify(financePaymentVerifier).requirePaid(
                "SRV-JC-DEMO-001", jobCardId, new BigDecimal("165.00"));
    }

    @Test
    void customerInvoiceHandoverFailsClosedWhenFinanceAdapterIsUnavailable() {
        UUID jobCardId = UUID.randomUUID();
        JobCard card = jobCard(jobCardId, "PAYMENT_PENDING");
        card.setBillingMode("CUSTOMER_PAY");
        JobTask customerTask = policyTask(jobCardId, "CUSTOMER");
        customerTask.setApprovalStatus("APPROVED");
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(serviceQuotationRepository.findByJobCardId(jobCardId))
                .thenReturn(List.of(approvedQuotation(jobCardId)));
        jobCardService.setFinancePaymentVerifier(new UnavailableFinancePaymentVerifier());

        BusinessException exception = assertThrows(BusinessException.class,
                () -> jobCardService.handover(jobCardId, "cashier"));

        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, exception.getStatus());
        assertEquals("FINANCE_PAYMENT_VERIFICATION_UNAVAILABLE", exception.getCode());
        verify(jobCardRepository, never()).save(card);
    }

    @Test
    void handoverRejectsJobCardThatIsNotPaymentPending() {
        UUID jobCardId = UUID.randomUUID();
        JobCard jobCard = jobCard(jobCardId, "QC_PASSED");
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(jobCard));

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class, () -> jobCardService.handover(jobCardId, "advisor"));

        assertEquals(HttpStatus.CONFLICT, exception.getStatusCode());
        verify(jobCardRepository, never()).save(jobCard);
        verify(statusHistoryRepository, never()).save(org.mockito.ArgumentMatchers.any());
    }

    @Test
    void checkoutCreatesInvoiceDtoAndMovesJobCardToPaymentPending() {
        UUID jobCardId = UUID.randomUUID();
        JobCard jobCard = jobCard(jobCardId, "QC_PASSED");
        ServiceQuotation quotation = approvedQuotation(jobCardId);
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(jobCard));
        when(serviceQuotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of(quotation));
        when(qcInspectionRepository.findByJobCardIdOrderByInspectedAtDescIdDesc(jobCardId))
                .thenReturn(List.of(passedInspection(jobCardId)));
        when(jobCardRepository.save(jobCard)).thenReturn(jobCard);

        InvoiceDTO invoice = jobCardService.checkout(jobCardId);

        assertEquals("PAYMENT_PENDING", jobCard.getStatus());
        assertEquals(quotation.getGrandTotal(), invoice.totalAmount());
        assertEquals(quotation.getTotalLaborCost().add(quotation.getTotalPartsCost()), invoice.subtotal());
        assertEquals(jobCardId, invoice.jobCardId());
        verify(jobCardRepository).save(jobCard);
    }

    @Test
    void startingJobCardIssuesOnlyPartsLinkedToEligibleTasksAndLegacyParts() {
        UUID jobCardId = UUID.randomUUID();
        UUID validTaskId = UUID.randomUUID();
        UUID rejectedTaskId = UUID.randomUUID();
        UUID cancelledTaskId = UUID.randomUUID();
        UUID diagnosisTaskId = UUID.randomUUID();
        JobCard card = jobCard(jobCardId, "CUSTOMER_APPROVED");
        ServiceQuotation quotation = approvedQuotation(jobCardId);
        quotation.setPartsReservedAt(LocalDateTime.now());
        quotation.setPartsItems("""
                [
                  {"partNumber":"VALID","quantity":1,"unitPrice":10,"taskId":"%s"},
                  {"partNumber":"REJECTED","quantity":2,"unitPrice":20,"taskId":"%s"},
                  {"partNumber":"CANCELLED","quantity":3,"unitPrice":30,"taskId":"%s"},
                  {"partNumber":"DIAGNOSIS","quantity":4,"unitPrice":40,"taskId":"%s"},
                  {"partNumber":"LEGACY","quantity":5,"unitPrice":50,"taskId":null}
                ]
                """.formatted(validTaskId, rejectedTaskId, cancelledTaskId, diagnosisTaskId));

        JobTask validTask = eligibleIssueTask(jobCardId, validTaskId, "DISPATCHED", "APPROVED", "REPAIR");
        JobTask rejectedTask = eligibleIssueTask(jobCardId, rejectedTaskId, "DISPATCHED", "REJECTED", "REPAIR");
        JobTask cancelledTask = eligibleIssueTask(jobCardId, cancelledTaskId, "CANCELLED", "APPROVED", "REPAIR");
        JobTask diagnosisTask = eligibleIssueTask(jobCardId, diagnosisTaskId, "DISPATCHED", "APPROVED", "DIAGNOSIS");
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(jobTaskRepository.findByJobCardId(jobCardId))
                .thenReturn(List.of(validTask, rejectedTask, cancelledTask, diagnosisTask));
        when(serviceQuotationRepository.findByJobCardIdAndStatus(jobCardId, "APPROVED"))
                .thenReturn(List.of(quotation));

        jobCardService.updateStatus(jobCardId, "IN_PROGRESS", "advisor");

        var issueCaptor = org.mockito.ArgumentCaptor.forClass(
                com.mekong.workshop.dto.PartsIssueRequest.class);
        verify(partsClient).issueParts(eq(jobCardId), issueCaptor.capture());
        assertEquals(List.of(
                new com.mekong.workshop.dto.PartsIssueItemDTO("VALID", 1),
                new com.mekong.workshop.dto.PartsIssueItemDTO("LEGACY", 5)),
                issueCaptor.getValue().items());
    }

    private JobTask eligibleIssueTask(
            UUID jobCardId, UUID taskId, String status, String approvalStatus, String taskType) {
        JobTask task = new JobTask();
        task.setId(taskId);
        task.setJobCardId(jobCardId);
        task.setBillingParty("CUSTOMER");
        task.setStatus(status);
        task.setApprovalStatus(approvalStatus);
        task.setTaskType(taskType);
        return task;
    }

    @Test
    void invoiceCanBeReadAfterCheckoutAndNotBefore() {
        UUID jobCardId = UUID.randomUUID();
        JobCard card = jobCard(jobCardId, "PAYMENT_PENDING");
        card.setJobCardNumber("JC-2026-001");
        card.setBillingMode("WARRANTY_ONLY");
        JobTask policyTask = new JobTask();
        policyTask.setBillingParty("WARRANTY");
        policyTask.setStatus("FINISHED");
        when(jobCardRepository.findById(jobCardId)).thenReturn(Optional.of(card));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(policyTask));

        InvoiceDTO invoice = jobCardService.getInvoice(jobCardId);

        assertEquals("SRV-JC-2026-001", invoice.invoiceNumber());
        assertEquals(jobCardId, invoice.jobCardId());
        assertEquals(BigDecimal.ZERO.setScale(2), invoice.totalAmount());

        card.setStatus("QC_PASSED");
        BusinessException exception = assertThrows(
                BusinessException.class, () -> jobCardService.getInvoice(jobCardId));
        assertEquals(HttpStatus.NOT_FOUND, exception.getStatus());
        assertEquals("INVOICE_NOT_FOUND", exception.getCode());
    }

    @Test
    void checkoutFailsWhenQcHasNotPassed() {
        UUID jobCardId = UUID.randomUUID();
        JobCard jobCard = jobCard(jobCardId, "QC_PASSED");
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(jobCard));
        when(serviceQuotationRepository.findByJobCardId(jobCardId))
                .thenReturn(List.of(approvedQuotation(jobCardId)));
        when(qcInspectionRepository.findByJobCardIdOrderByInspectedAtDescIdDesc(jobCardId)).thenReturn(List.of());

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class, () -> jobCardService.checkout(jobCardId));

        assertEquals(HttpStatus.BAD_REQUEST, exception.getStatusCode());
        assertEquals("QC_NOT_PASSED", ((BusinessException) exception).getCode());
        verify(jobCardRepository, never()).save(jobCard);
    }

    @Test
    void checkoutIsIdempotentWhenCalledAgainAfterJobCardIsCompleted() {
        UUID jobCardId = UUID.randomUUID();
        JobCard jobCard = jobCard(jobCardId, "QC_PASSED");
        ServiceQuotation quotation = approvedQuotation(jobCardId);
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(jobCard));
        when(serviceQuotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of(quotation));
        when(qcInspectionRepository.findByJobCardIdOrderByInspectedAtDescIdDesc(jobCardId))
                .thenReturn(List.of(passedInspection(jobCardId)));
        when(jobCardRepository.save(jobCard)).thenReturn(jobCard);

        InvoiceDTO first = jobCardService.checkout(jobCardId);
        jobCard.setStatus("COMPLETED");
        InvoiceDTO second = jobCardService.checkout(jobCardId);

        assertEquals(first, second);
        assertEquals(quotation.getGrandTotal(), second.totalAmount());
        verify(jobCardRepository, times(1)).save(jobCard);
    }

    @Test
    void inspectionOnlyCheckoutCollectsFeeAndCompletesInspection() {
        UUID jobCardId = UUID.randomUUID();
        JobCard jobCard = jobCard(jobCardId, "INSPECTING");
        jobCard.setResolution("INSPECTION_ONLY");
        jobCard.setInspectionFeePayable(new java.math.BigDecimal("300000.00"));
        JobTask cancelledDiagnosis = new JobTask();
        cancelledDiagnosis.setTaskType("DIAGNOSIS");
        cancelledDiagnosis.setStatus("CANCELLED");
        cancelledDiagnosis.setNotes("Old result");
        JobTask diagnosis = new JobTask();
        diagnosis.setTaskType("DIAGNOSIS");
        diagnosis.setStatus("FINISHED");
        diagnosis.setNotes("Đã kiểm tra 9 hệ thống");
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(jobCard));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(cancelledDiagnosis, diagnosis));
        when(jobCardRepository.save(jobCard)).thenReturn(jobCard);

        InvoiceDTO invoice = jobCardService.checkout(jobCardId);

        assertEquals("INSPECTION_COMPLETED", jobCard.getStatus());
        assertTrue(jobCard.getInspectionFeeCollectedAt() != null);
        assertEquals(new java.math.BigDecimal("300000.00"), invoice.subtotal());
        assertEquals(new java.math.BigDecimal("30000.00"), invoice.taxAmount());
        assertEquals(new java.math.BigDecimal("330000.00"), invoice.totalAmount());
        verify(financePaymentVerifier).requirePaid(
                invoice.invoiceNumber(), jobCardId, new java.math.BigDecimal("330000.00"));
        verify(jobCardRepository).save(jobCard);
    }

    @Test
    void inspectionOnlyCheckoutRejectsWhenAllDiagnosisTasksAreCancelled() {
        UUID jobCardId = UUID.randomUUID();
        JobCard jobCard = jobCard(jobCardId, "INSPECTING");
        jobCard.setResolution("INSPECTION_ONLY");
        jobCard.setInspectionFeePayable(new BigDecimal("300000.00"));
        JobTask cancelledDiagnosis = new JobTask();
        cancelledDiagnosis.setTaskType("DIAGNOSIS");
        cancelledDiagnosis.setStatus("CANCELLED");
        cancelledDiagnosis.setNotes("Completed before cancellation");
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(jobCard));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(cancelledDiagnosis));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> jobCardService.checkout(jobCardId));

        assertEquals("INSPECTION_DIAGNOSIS_TASKS_EMPTY", exception.getCode());
        assertEquals(HttpStatus.CONFLICT, exception.getStatus());
        verify(jobCardRepository, never()).save(jobCard);
    }

    @Test
    void packageInspectionCheckoutUsesAcceptedCompleteReportInsteadOfDiagnosisNotes() {
        UUID jobCardId = UUID.randomUUID();
        JobCard card = jobCard(jobCardId, "INSPECTING");
        card.setResolution("INSPECTION_ONLY");
        card.setInspectionPackageCode("GENERAL");
        card.setInspectionFeePayable(new BigDecimal("300000.00"));
        InspectionReport report = new InspectionReport();
        report.setId(UUID.randomUUID());
        report.setJobCardId(jobCardId);
        report.setStatus("ACCEPTED");
        InspectionReportItem checked = new InspectionReportItem();
        checked.setStatus("PASS");
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(inspectionReportRepository.findFirstByJobCardIdOrderByCreatedAtDesc(jobCardId))
                .thenReturn(Optional.of(report));
        when(inspectionReportItemRepository.findByInspectionReportIdOrderBySystemGroupCodeAscItemNameAsc(
                report.getId())).thenReturn(List.of(checked));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of());
        when(jobCardRepository.save(card)).thenReturn(card);

        InvoiceDTO invoice = jobCardService.checkout(jobCardId);

        assertEquals(new BigDecimal("300000.00"), invoice.subtotal());
        assertEquals(new BigDecimal("30000.00"), invoice.taxAmount());
        assertEquals(new BigDecimal("330000.00"), invoice.totalAmount());
        assertEquals("INSPECTION_COMPLETED", card.getStatus());
        verify(financePaymentVerifier).requirePaid(
                invoice.invoiceNumber(), jobCardId, new BigDecimal("330000.00"));
        verify(jobCardRepository).save(card);
    }

    @Test
    void packageInspectionCheckoutRejectsAcceptedReportWithUncheckedItems() {
        UUID jobCardId = UUID.randomUUID();
        JobCard card = jobCard(jobCardId, "INSPECTING");
        card.setResolution("INSPECTION_ONLY");
        card.setInspectionPackageCode("GENERAL");
        card.setInspectionFeePayable(new BigDecimal("300000.00"));
        InspectionReport report = new InspectionReport();
        report.setId(UUID.randomUUID());
        report.setJobCardId(jobCardId);
        report.setStatus("ACCEPTED");
        InspectionReportItem unchecked = new InspectionReportItem();
        unchecked.setStatus("NOT_CHECKED");
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(inspectionReportRepository.findFirstByJobCardIdOrderByCreatedAtDesc(jobCardId))
                .thenReturn(Optional.of(report));
        when(inspectionReportItemRepository.findByInspectionReportIdOrderBySystemGroupCodeAscItemNameAsc(
                report.getId())).thenReturn(List.of(unchecked));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> jobCardService.checkout(jobCardId));

        assertEquals(HttpStatus.CONFLICT, exception.getStatus());
        assertEquals("INSPECTION_REPORT_INCOMPLETE", exception.getCode());
        verify(jobCardRepository, never()).save(card);
    }

    @Test
    void inspectionCompletedTransitionUsesCompleteAcceptedPackageReport() {
        UUID jobCardId = UUID.randomUUID();
        JobCard card = jobCard(jobCardId, "INSPECTING");
        card.setResolution("INSPECTION_ONLY");
        card.setInspectionPackageCode("GENERAL");
        card.setInspectionFeeCollectedAt(LocalDateTime.now());
        InspectionReport report = new InspectionReport();
        report.setId(UUID.randomUUID());
        report.setStatus("ACCEPTED");
        InspectionReportItem checked = new InspectionReportItem();
        checked.setStatus("PASS");
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(inspectionReportRepository.findFirstByJobCardIdOrderByCreatedAtDesc(jobCardId))
                .thenReturn(Optional.of(report));
        when(inspectionReportItemRepository.findByInspectionReportIdOrderBySystemGroupCodeAscItemNameAsc(
                report.getId())).thenReturn(List.of(checked));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of());
        when(jobCardRepository.save(card)).thenReturn(card);

        assertEquals("INSPECTION_COMPLETED",
                jobCardService.updateStatus(jobCardId, "INSPECTION_COMPLETED", "advisor").getStatus());
        verify(jobCardRepository).save(card);
    }

    @Test
    void inspectionPackageSwitchUpdatesFeesTasksAndIsIdempotent() {
        UUID cardId = UUID.randomUUID();
        JobCard card = jobCard(cardId, "INSPECTING");
        card.setInspectionPackageCode("BASIC");
        card.setInspectionSystemCodes("[\"BRAKE\"]");
        JobTask oldDiagnosis = new JobTask();
        oldDiagnosis.setTaskType("DIAGNOSIS");
        oldDiagnosis.setStatus("PENDING");
        oldDiagnosis.setBayId((short) 2);
        InspectionGroup engine = new InspectionGroup();
        engine.setCode("ENGINE");
        engine.setName("Động cơ");
        engine.setActive(true);
        var quote = new InspectionPackageQuoteResponse("GENERAL", 1,
                new BigDecimal("300000.00"), BigDecimal.ZERO, BigDecimal.ZERO,
                new BigDecimal("300000.00"), "policy");
        when(jobCardRepository.findByIdForUpdate(cardId)).thenReturn(Optional.of(card));
        when(jobTaskRepository.findByJobCardIdForUpdate(cardId)).thenReturn(List.of(oldDiagnosis));
        when(inspectionReportRepository.findFirstByJobCardIdOrderByCreatedAtDesc(cardId))
                .thenReturn(Optional.empty());
        when(inspectionCatalogService.quote(eq("GENERAL"), any()))
                .thenReturn(quote);
        when(inspectionCatalogService.listGroups()).thenReturn(List.of(engine));
        when(jobCardRepository.save(card)).thenReturn(card);

        InspectionSelectionRequest request = new InspectionSelectionRequest("GENERAL", List.of("ENGINE"));
        jobCardService.updateInspectionSelection(cardId, request, "advisor");
        jobCardService.updateInspectionSelection(cardId, request, "advisor");

        assertEquals("GENERAL", card.getInspectionPackageCode());
        assertEquals("[\"ENGINE\"]", card.getInspectionSystemCodes());
        assertEquals(new BigDecimal("300000.00"), card.getInspectionFeePayable());
        assertEquals("CANCELLED", oldDiagnosis.getStatus());
        verify(inspectionReportService, times(1))
                .resetForPackageSelection(card, "GENERAL", List.of("ENGINE"));
        verify(jobTaskRepository, times(1)).save(any(JobTask.class));
        verify(jobCardRepository, times(1)).save(card);
    }

    @Test
    void inspectionPackageSwitchRejectsLockedOrStartedWorkAndDoesNotMutateCard() {
        UUID cardId = UUID.randomUUID();
        JobCard card = jobCard(cardId, "INTAKE");
        card.setInspectionPackageCode("BASIC");
        card.setInspectionSystemCodes("[\"BRAKE\"]");
        JobTask startedRepair = new JobTask();
        startedRepair.setTaskType("REPAIR");
        startedRepair.setStatus("IN_PROGRESS");
        when(jobCardRepository.findByIdForUpdate(cardId)).thenReturn(Optional.of(card));
        when(jobTaskRepository.findByJobCardIdForUpdate(cardId)).thenReturn(List.of(startedRepair));
        when(inspectionCatalogService.quote(eq("GENERAL"), any()))
                .thenReturn(new InspectionPackageQuoteResponse("GENERAL", 1,
                        BigDecimal.ONE, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ONE, "policy"));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> jobCardService.updateInspectionSelection(
                        cardId, new InspectionSelectionRequest("GENERAL", List.of("ENGINE")), "advisor"));

        assertEquals("INSPECTION_PACKAGE_LOCKED", exception.getCode());
        assertEquals("BASIC", card.getInspectionPackageCode());
        verify(jobCardRepository, never()).save(card);
        verify(inspectionReportService, never()).resetForPackageSelection(any(), anyString(), anyList());
    }

    @Test
    void inspectionPackageSwitchRejectsAcceptedReport() {
        UUID cardId = UUID.randomUUID();
        UUID reportId = UUID.randomUUID();
        JobCard card = jobCard(cardId, "INSPECTING");
        card.setInspectionPackageCode("BASIC");
        card.setInspectionSystemCodes("[\"BRAKE\"]");
        InspectionReport accepted = new InspectionReport();
        accepted.setId(reportId);
        accepted.setStatus("ACCEPTED");
        when(jobCardRepository.findByIdForUpdate(cardId)).thenReturn(Optional.of(card));
        when(inspectionCatalogService.quote(eq("GENERAL"), any()))
                .thenReturn(new InspectionPackageQuoteResponse("GENERAL", 1,
                        BigDecimal.ONE, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ONE, "policy"));
        when(jobTaskRepository.findByJobCardIdForUpdate(cardId)).thenReturn(List.of());
        when(inspectionReportRepository.findFirstByJobCardIdOrderByCreatedAtDesc(cardId))
                .thenReturn(Optional.of(accepted));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> jobCardService.updateInspectionSelection(
                        cardId, new InspectionSelectionRequest("GENERAL", List.of("ENGINE")), "advisor"));

        assertEquals("INSPECTION_PACKAGE_LOCKED", exception.getCode());
        verify(inspectionReportService, never()).resetForPackageSelection(any(), anyString(), anyList());
        verify(jobCardRepository, never()).save(card);
    }

    @Test
    void inspectionPackageSwitchFailureBeforeMutationLeavesCardUnchanged() {
        UUID cardId = UUID.randomUUID();
        JobCard card = jobCard(cardId, "INTAKE");
        card.setInspectionPackageCode("BASIC");
        card.setInspectionSystemCodes("[\"BRAKE\"]");
        when(jobCardRepository.findByIdForUpdate(cardId)).thenReturn(Optional.of(card));
        when(jobTaskRepository.findByJobCardIdForUpdate(cardId)).thenReturn(List.of());
        when(inspectionCatalogService.quote(eq("GENERAL"), any()))
                .thenReturn(new InspectionPackageQuoteResponse("GENERAL", 1,
                        BigDecimal.ONE, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ONE, "policy"));
        doThrow(new BusinessException(HttpStatus.CONFLICT, "INSPECTION_PACKAGE_LOCKED", "locked"))
                .when(inspectionReportService)
                .resetForPackageSelection(card, "GENERAL", List.of("ENGINE"));

        assertThrows(BusinessException.class, () -> jobCardService.updateInspectionSelection(
                cardId, new InspectionSelectionRequest("GENERAL", List.of("ENGINE")), "advisor"));

        assertEquals("BASIC", card.getInspectionPackageCode());
        assertEquals("[\"BRAKE\"]", card.getInspectionSystemCodes());
        verify(jobCardRepository, never()).save(card);
        verify(jobTaskRepository, never()).save(any(JobTask.class));
    }

    @Test
    void inspectionCompletionUsesActiveFinishedDiagnosisTasks() {
        UUID jobCardId = UUID.randomUUID();
        JobCard jobCard = jobCard(jobCardId, "INSPECTING");
        jobCard.setResolution("INSPECTION_ONLY");
        jobCard.setInspectionFeeCollectedAt(LocalDateTime.now());
        JobTask cancelledDiagnosis = new JobTask();
        cancelledDiagnosis.setTaskType("DIAGNOSIS");
        cancelledDiagnosis.setStatus("CANCELLED");
        cancelledDiagnosis.setNotes("Old result");
        JobTask diagnosis = new JobTask();
        diagnosis.setTaskType("DIAGNOSIS");
        diagnosis.setStatus("FINISHED");
        diagnosis.setNotes("Current inspection result");
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(jobCard));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(cancelledDiagnosis, diagnosis));
        when(jobCardRepository.save(jobCard)).thenReturn(jobCard);

        jobCardService.updateStatus(jobCardId, "INSPECTION_COMPLETED", "advisor");

        assertEquals("INSPECTION_COMPLETED", jobCard.getStatus());
        verify(jobCardRepository).save(jobCard);
    }

    @Test
    void packageConsentCanMoveIntakeDirectlyToCustomerApproved() {
        UUID jobCardId = UUID.randomUUID();
        JobCard jobCard = jobCard(jobCardId, "INTAKE");
        jobCard.setServiceType("PERIODIC_MAINTENANCE");
        JobTask packageTask = new JobTask();
        packageTask.setTaskType("MAINTENANCE");
        packageTask.setApprovalOrigin("IN_PACKAGE");
        packageTask.setApprovalStatus("NOT_REQUIRED");
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(jobCard));
        when(jobCardRepository.findById(jobCardId)).thenReturn(Optional.of(jobCard));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(packageTask));
        when(jobCardRepository.save(jobCard)).thenReturn(jobCard);

        jobCardService.updateStatus(jobCardId, "CUSTOMER_APPROVED", "advisor");

        assertEquals("CUSTOMER_APPROVED", jobCard.getStatus());
        verify(jobCardRepository).save(jobCard);
    }

    @Test
    void packageOnlyCheckoutDoesNotRequireApprovedQuotation() {
        UUID jobCardId = UUID.randomUUID();
        JobCard jobCard = jobCard(jobCardId, "QC_PASSED");
        jobCard.setServiceType("PERIODIC_MAINTENANCE");
        JobTask packageTask = new JobTask();
        packageTask.setTaskType("MAINTENANCE");
        packageTask.setApprovalOrigin("IN_PACKAGE");
        packageTask.setApprovalStatus("NOT_REQUIRED");
        packageTask.setStandardLaborHours(new java.math.BigDecimal("1.00"));
        packageTask.setHourlyRate(new java.math.BigDecimal("100000.00"));
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(jobCard));
        when(jobCardRepository.findById(jobCardId)).thenReturn(Optional.of(jobCard));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(packageTask));
        when(qcInspectionRepository.findByJobCardIdOrderByInspectedAtDescIdDesc(jobCardId))
                .thenReturn(List.of(passedInspection(jobCardId)));
        when(jobCardRepository.save(jobCard)).thenReturn(jobCard);

        InvoiceDTO invoice = jobCardService.checkout(jobCardId);

        assertEquals("PAYMENT_PENDING", jobCard.getStatus());
        assertEquals(new java.math.BigDecimal("110000.00"), invoice.totalAmount());
    }

    @Test
    void updateStatusWaitingPartsToCancelledDelegatesToCancelAndCleansUpResources() {
        UUID jobCardId = UUID.randomUUID();
        UUID techId = UUID.randomUUID();
        UUID poId = UUID.randomUUID();
        JobCard waitingCard = jobCard(jobCardId, "WAITING_PARTS");

        JobTask dispatchedTask = dispatchTask(jobCardId, "DISPATCHED", "APPROVED");
        dispatchedTask.setTechnicianId(techId);
        dispatchedTask.setBayId((short) 2);
        JobTask inProgressTask = dispatchTask(jobCardId, "IN_PROGRESS", "APPROVED");
        inProgressTask.setTechnicianId(techId);
        inProgressTask.setBayId((short) 2);

        ServiceQuotation reservedQuote = approvedQuotation(jobCardId);
        reservedQuote.setQuotationVersion(1);
        reservedQuote.setPartsReservedAt(LocalDateTime.of(2026, 12, 25, 8, 30));
        reservedQuote.setPartsItems("[{\"partNumber\":\"PT-01\",\"quantity\":1}]");

        PartsBackorderResponse draftBackorder = new PartsBackorderResponse(
                poId, "PO-WP-01", "DRAFT", null, null, null, jobCardId, 1, 1, 0,
                List.of(new PartsBackorderItemResponse(1, UUID.randomUUID(), "PT-01", "Part 1", 1, 0, 1, jobCardId, null)));
        PartsBackorderCancelResponse cancelledPo = new PartsBackorderCancelResponse(
                poId, "PO-WP-01", "CANCELLED", null, null, null, null,
                "Hủy phiếu sửa chữa từ trạng thái chờ phụ tùng.", jobCardId, 1, 1, 0, List.of());

        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(waitingCard));
        when(jobTaskRepository.findByJobCardIdForUpdate(jobCardId))
                .thenReturn(List.of(dispatchedTask, inProgressTask));
        when(serviceQuotationRepository.findByJobCardIdForUpdate(jobCardId))
                .thenReturn(List.of(reservedQuote));
        when(partsClient.getBackorders(jobCardId)).thenReturn(List.of(draftBackorder));
        when(partsClient.cancelBackorder(eq(poId), any(PartsBackorderCancelRequest.class)))
                .thenReturn(cancelledPo);
        when(jobCardRepository.save(waitingCard)).thenReturn(waitingCard);

        JobCard cancelled = jobCardService.updateStatus(jobCardId, "CANCELLED", "service.advisor");

        assertEquals("CANCELLED", cancelled.getStatus());
        assertNotNull(cancelled.getEndTime());
        assertEquals("Hủy phiếu sửa chữa từ trạng thái chờ phụ tùng.", cancelled.getCancelledReason());
        assertEquals("CANCELLED", dispatchedTask.getStatus());
        assertNull(dispatchedTask.getTechnicianId());
        assertNull(dispatchedTask.getBayId());
        assertEquals("CANCELLED", inProgressTask.getStatus());
        assertNull(inProgressTask.getTechnicianId());
        assertNull(inProgressTask.getBayId());
        assertNull(reservedQuote.getPartsReservedAt());
        verify(partsClient).releaseParts(eq(jobCardId), any(PartsReleaseRequest.class));
        verify(partsClient).cancelBackorder(eq(poId), any(PartsBackorderCancelRequest.class));
        ArgumentCaptor<JobCardStatusHistory> historyCaptor = ArgumentCaptor.forClass(JobCardStatusHistory.class);
        verify(statusHistoryRepository, times(1)).save(historyCaptor.capture());
        assertEquals("CANCELLED", historyCaptor.getValue().getStatus());
        ArgumentCaptor<JobCardChangeLog> changeCaptor = ArgumentCaptor.forClass(JobCardChangeLog.class);
        verify(changeLogRepository, org.mockito.Mockito.atLeastOnce()).save(changeCaptor.capture());
        assertTrue(changeCaptor.getAllValues().stream()
                .anyMatch(log -> "RO_CANCELLED".equals(log.getActionType())));
    }

    @Test
    void updateStatusWaitingPartsToCancelledRejectsWhenJobCardHasFinishedTask() {
        UUID jobCardId = UUID.randomUUID();
        JobCard waitingCard = jobCard(jobCardId, "WAITING_PARTS");
        JobTask finishedTask = dispatchTask(jobCardId, "FINISHED", "APPROVED");
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(waitingCard));
        when(jobTaskRepository.findByJobCardIdForUpdate(jobCardId)).thenReturn(List.of(finishedTask));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> jobCardService.updateStatus(jobCardId, "CANCELLED", "service.advisor"));

        assertEquals(HttpStatus.CONFLICT, exception.getStatus());
        assertEquals("JOB_CARD_HAS_FINISHED_TASKS", exception.getCode());
    }

    @Test
    void customerApprovedToWaitingPartsToInProgressRequiresDispatchBeforeStarting() {
        UUID jobCardId = UUID.randomUUID();
        JobCard card = jobCard(jobCardId, "CUSTOMER_APPROVED");
        card.setServiceType("GENERAL_REPAIR");
        JobTask pendingTask = dispatchTask(jobCardId, "PENDING", "APPROVED");
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(pendingTask));
        when(jobCardRepository.save(card)).thenReturn(card);

        assertEquals("WAITING_PARTS",
                jobCardService.updateStatus(jobCardId, "WAITING_PARTS", "service.advisor").getStatus());

        BusinessException exception = assertThrows(BusinessException.class,
                () -> jobCardService.updateStatus(jobCardId, "IN_PROGRESS", "service.advisor"));

        assertEquals(HttpStatus.CONFLICT, exception.getStatus());
        assertEquals("DISPATCH_REQUIRED", exception.getCode());
    }

    @Test
    void dispatchOnWaitingPartsPreservesStatusAndUnblocksTransitionToInProgress() {
        UUID jobCardId = UUID.randomUUID();
        UUID leadId = UUID.randomUUID();
        Short bayId = 3;
        JobCard card = jobCard(jobCardId, "CUSTOMER_APPROVED");
        card.setServiceType("GENERAL_REPAIR");
        JobTask eligible = dispatchTask(jobCardId, "PENDING", "APPROVED");
        WorkshopPersonnel lead = new WorkshopPersonnel(leadId, "KTV chính", "TECHNICIAN");
        ServiceBay bay = mock(ServiceBay.class);
        when(bay.getId()).thenReturn(bayId);
        when(bay.getBayNumber()).thenReturn("B-03");

        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(serviceQuotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of(approvedQuotation(jobCardId)));
        when(workshopPersonnelRepository.findByIdForUpdate(leadId)).thenReturn(Optional.of(lead));
        when(serviceBayRepository.findActiveByIdForUpdate(bayId)).thenReturn(Optional.of(bay));
        when(jobTaskRepository.findByJobCardIdForUpdate(jobCardId)).thenReturn(List.of(eligible));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(eligible));
        when(jobCardRepository.save(card)).thenReturn(card);

        assertEquals("WAITING_PARTS",
                jobCardService.updateStatus(jobCardId, "WAITING_PARTS", "service.advisor").getStatus());

        var dispatchResult = jobCardService.dispatch(
                jobCardId, new JobCardDispatchRequest(bayId, leadId, null), "foreman.qc");

        assertEquals(1, dispatchResult.dispatchedTaskCount());
        assertEquals("WAITING_PARTS", card.getStatus());
        assertEquals(leadId, card.getLeadTechnicianId());
        assertEquals(bayId, card.getPrimaryBayId());

        JobCard started = jobCardService.updateStatus(jobCardId, "IN_PROGRESS", "foreman.qc");
        assertEquals("IN_PROGRESS", started.getStatus());
        assertNotNull(started.getStartTime());
    }

    @Test
    void resumeInProgressFromWaitingPartsSucceedsAndPreservesOriginalStartTime() {
        UUID jobCardId = UUID.randomUUID();
        LocalDateTime originalStartTime = LocalDateTime.of(2026, 12, 25, 9, 15);
        JobCard card = jobCard(jobCardId, "IN_PROGRESS");
        card.setServiceType("GENERAL_REPAIR");
        card.setStartTime(originalStartTime);
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of());
        when(serviceQuotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of(approvedQuotation(jobCardId)));
        when(jobCardRepository.save(card)).thenReturn(card);

        assertEquals("WAITING_PARTS",
                jobCardService.updateStatus(jobCardId, "WAITING_PARTS", "foreman.qc").getStatus());

        JobCard resumed = jobCardService.updateStatus(jobCardId, "IN_PROGRESS", "foreman.qc");

        assertEquals("IN_PROGRESS", resumed.getStatus());
        assertEquals(originalStartTime, resumed.getStartTime());
        verify(statusHistoryRepository, times(2)).save(any(JobCardStatusHistory.class));
    }

    @Test
    void dispatchRejectsHelperTechnicianBusyOnAnotherOpenJobCard() {
        UUID jobCardId = UUID.randomUUID();
        UUID leadId = UUID.randomUUID();
        UUID helperId = UUID.randomUUID();
        Short bayId = 4;
        JobCard card = new JobCard();
        card.setId(jobCardId);
        card.setStatus("INTAKE");
        JobCard otherOpenCard = new JobCard();
        otherOpenCard.setId(UUID.randomUUID());
        otherOpenCard.setStatus("CUSTOMER_APPROVED");
        otherOpenCard.setHelperTechnicianId(helperId);
        ServiceBay bay = mock(ServiceBay.class);
        when(bay.getId()).thenReturn(bayId);
        when(workshopPersonnelRepository.findByIdForUpdate(leadId)).thenReturn(Optional.of(
                new WorkshopPersonnel(leadId, "KTV chính", "TECHNICIAN")));
        when(workshopPersonnelRepository.findByIdForUpdate(helperId)).thenReturn(Optional.of(
                new WorkshopPersonnel(helperId, "KTV phụ", "TECHNICIAN")));
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(serviceQuotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of());
        when(serviceBayRepository.findActiveByIdForUpdate(bayId)).thenReturn(Optional.of(bay));
        when(jobCardRepository.findByLeadTechnicianIdOrHelperTechnicianId(leadId, leadId))
                .thenReturn(List.of());
        when(jobCardRepository.findByLeadTechnicianIdOrHelperTechnicianId(helperId, helperId))
                .thenReturn(List.of(otherOpenCard));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> jobCardService.dispatch(
                        jobCardId, new JobCardDispatchRequest(bayId, leadId, helperId), "foreman"));

        assertEquals(HttpStatus.CONFLICT, exception.getStatus());
        assertEquals("TECHNICIAN_BUSY", exception.getCode());
        verify(jobCardRepository, never()).save(card);
    }

    @Test
    void inspectionCompletedJobCardRejectsUpdateDetailsCancelAndReservePolicyParts() {
        UUID jobCardId = UUID.randomUUID();
        JobCard card = jobCard(jobCardId, "INSPECTION_COMPLETED");
        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));

        BusinessException update = assertThrows(BusinessException.class,
                () -> jobCardService.updateDetails(jobCardId,
                        new com.mekong.workshop.dto.JobCardUpdateRequest(null, 12000, null, null), "advisor"));
        BusinessException cancel = assertThrows(BusinessException.class,
                () -> jobCardService.cancel(jobCardId, "Hủy", "advisor"));
        BusinessException reserve = assertThrows(BusinessException.class,
                () -> jobCardService.reservePolicyParts(jobCardId,
                        new com.mekong.workshop.dto.PolicyPartsRequest(List.of(), null), "advisor"));

        for (BusinessException exception : List.of(update, cancel, reserve)) {
            assertEquals(HttpStatus.CONFLICT, exception.getStatus());
            assertEquals("JOB_CARD_INVALID_STATE", exception.getCode());
        }
        verify(jobCardRepository, never()).save(card);
        verifyNoInteractions(partsClient);
    }

    @Test
    void createTrimsAndUppercasesVinBeforeLookupAndPersist() {
        JobCard card = jobCard(UUID.randomUUID(), "COMPLETED");
        card.setVin("  rl4bz3cdx00000001 ");
        card.setServiceAdvisorId(UUID.randomUUID());
        card.setForemanId(UUID.randomUUID());
        card.setIntakeOdometer(1000);
        card.setFuelLevel("HALF");
        card.setInitialSymptoms("Test");
        when(customerVehicleRepository.existsById("RL4BZ3CDX00000001")).thenReturn(true);

        JobCard created = jobCardService.create(card, "advisor");

        assertEquals("RL4BZ3CDX00000001", created.getVin());
        verify(customerVehicleRepository).findByVinForUpdate("RL4BZ3CDX00000001");
    }

    private JobCard jobCard(UUID id, String status) {
        JobCard jobCard = new JobCard();
        jobCard.setId(id);
        jobCard.setJobCardNumber("JC-DEMO-001");
        jobCard.setCustomerId(UUID.randomUUID());
        jobCard.setStatus(status);
        return jobCard;
    }

    private JobTask policyTask(UUID jobCardId, String billingParty) {
        JobTask task = new JobTask();
        task.setId(UUID.randomUUID());
        task.setJobCardId(jobCardId);
        task.setTaskName("Policy service");
        task.setTaskType("REPAIR");
        task.setBillingParty(billingParty);
        task.setApprovalStatus("NOT_REQUIRED");
        task.setStatus("FINISHED");
        task.setStandardLaborHours(BigDecimal.ONE);
        task.setHourlyRate(BigDecimal.ZERO);
        return task;
    }

    private ServiceQuotation approvedQuotation(UUID jobCardId) {
        ServiceQuotation quotation = new ServiceQuotation();
        quotation.setId(UUID.randomUUID());
        quotation.setJobCardId(jobCardId);
        quotation.setCurrent(true);
        quotation.setTotalLaborCost(new java.math.BigDecimal("100.00"));
        quotation.setTotalPartsCost(new java.math.BigDecimal("50.00"));
        quotation.setTaxAmount(new java.math.BigDecimal("15.00"));
        quotation.setGrandTotal(new java.math.BigDecimal("165.00"));
        quotation.setCustomerApprovedAt(java.time.LocalDateTime.now());
        quotation.setStatus("APPROVED");
        return quotation;
    }

    private QcInspection passedInspection(UUID jobCardId) {
        QcInspection inspection = new QcInspection();
        inspection.setJobCardId(jobCardId);
        inspection.setResult("PASSED");
        return inspection;
    }
}
