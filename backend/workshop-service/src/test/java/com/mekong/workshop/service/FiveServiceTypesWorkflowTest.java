package com.mekong.workshop.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.dto.GenerateQuotationRequest;
import com.mekong.workshop.dto.InspectionPackageQuoteResponse;
import com.mekong.workshop.dto.InvoiceDTO;
import com.mekong.workshop.dto.JobCardFromReceptionRequest;
import com.mekong.workshop.dto.PartsCatalogItemDTO;
import com.mekong.workshop.dto.QuotationPart;
import com.mekong.workshop.entity.Appointment;
import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.entity.InspectionGroup;
import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.entity.MaintenancePackage;
import com.mekong.workshop.entity.MaintenancePackageOperation;
import com.mekong.workshop.entity.QcInspection;
import com.mekong.workshop.entity.RecallCampaignEntity;
import com.mekong.workshop.entity.RecallCampaignVin;
import com.mekong.workshop.entity.Reception;
import com.mekong.workshop.entity.ServiceOperation;
import com.mekong.workshop.entity.ServiceQuotation;
import com.mekong.workshop.entity.ServiceRequestItem;
import com.mekong.workshop.entity.WarrantyClaim;
import com.mekong.workshop.entity.WarrantyPolicy;
import com.mekong.workshop.entity.WorkshopPersonnel;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.repository.AppointmentRepository;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.repository.JobCardChangeLogRepository;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.JobCardStatusHistoryRepository;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.MaintenancePackageOperationRepository;
import com.mekong.workshop.repository.MaintenancePackageRepository;
import com.mekong.workshop.repository.QcInspectionRepository;
import com.mekong.workshop.repository.RecallCampaignRepository;
import com.mekong.workshop.repository.RecallCampaignVinRepository;
import com.mekong.workshop.repository.ReceptionRepository;
import com.mekong.workshop.repository.ServiceOperationRepository;
import com.mekong.workshop.repository.ServiceQuotationRepository;
import com.mekong.workshop.repository.ServiceRequestItemRepository;
import com.mekong.workshop.repository.WarrantyClaimRepository;
import com.mekong.workshop.repository.WarrantyPolicyRepository;
import com.mekong.workshop.repository.WorkshopPersonnelRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.simp.SimpMessagingTemplate;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class FiveServiceTypesWorkflowTest {
    private static final String VIN = "MHFBA3CD000990001";
    private static final UUID CUSTOMER_ID = UUID.fromString("11111111-1111-4111-8111-111111111201");
    private static final UUID ADVISOR_ID = UUID.fromString("11111111-1111-4111-8111-111111111106");
    private static final UUID FOREMAN_ID = UUID.fromString("11111111-1111-4111-8111-111111111107");

    private JobCardRepository jobCardRepository;
    private JobTaskRepository jobTaskRepository;
    private JobCardStatusHistoryRepository statusHistoryRepository;
    private CustomerVehicleRepository vehicleRepository;
    private ServiceQuotationRepository quotationRepository;
    private QcInspectionRepository qcRepository;
    private AppointmentRepository appointmentRepository;
    private ReceptionRepository receptionRepository;
    private ServiceRequestItemRepository requestItemRepository;
    private MaintenancePackageRepository packageRepository;
    private MaintenancePackageOperationRepository packageOperationRepository;
    private ServiceOperationRepository operationRepository;
    private WorkshopPersonnelRepository personnelRepository;
    private WarrantyClaimRepository warrantyClaimRepository;
    private WarrantyPolicyRepository warrantyPolicyRepository;
    private RecallCampaignRepository recallCampaignRepository;
    private RecallCampaignVinRepository recallCampaignVinRepository;
    private InspectionCatalogService inspectionCatalogService;
    private FinancePaymentVerifier financePaymentVerifier;
    private PartsClient partsClient;

    private JobCardService jobCardService;
    private ServiceQuotationService quotationService;

    private final Map<UUID, JobCard> savedCards = new HashMap<>();
    private final List<JobTask> savedTasks = new ArrayList<>();

    @BeforeEach
    void setUp() {
        savedCards.clear();
        savedTasks.clear();

        jobCardRepository = mock(JobCardRepository.class);
        jobTaskRepository = mock(JobTaskRepository.class);
        statusHistoryRepository = mock(JobCardStatusHistoryRepository.class);
        vehicleRepository = mock(CustomerVehicleRepository.class);
        quotationRepository = mock(ServiceQuotationRepository.class);
        qcRepository = mock(QcInspectionRepository.class);
        appointmentRepository = mock(AppointmentRepository.class);
        receptionRepository = mock(ReceptionRepository.class);
        requestItemRepository = mock(ServiceRequestItemRepository.class);
        packageRepository = mock(MaintenancePackageRepository.class);
        packageOperationRepository = mock(MaintenancePackageOperationRepository.class);
        operationRepository = mock(ServiceOperationRepository.class);
        personnelRepository = mock(WorkshopPersonnelRepository.class);
        warrantyClaimRepository = mock(WarrantyClaimRepository.class);
        warrantyPolicyRepository = mock(WarrantyPolicyRepository.class);
        recallCampaignRepository = mock(RecallCampaignRepository.class);
        recallCampaignVinRepository = mock(RecallCampaignVinRepository.class);
        inspectionCatalogService = mock(InspectionCatalogService.class);
        financePaymentVerifier = mock(FinancePaymentVerifier.class);
        partsClient = mock(PartsClient.class);

        CustomerVehicle vehicle = new CustomerVehicle();
        vehicle.setVin(VIN);
        vehicle.setCustomerId(CUSTOMER_ID);
        vehicle.setBrand("Toyota");
        vehicle.setModel("Vios");
        vehicle.setModelCode("VIOS");
        vehicle.setLicensePlate("60A-990.01");
        vehicle.setProductionYear((short) 2026);
        vehicle.setCurrentMileage(10_000);
        vehicle.setDeliveredAt(LocalDate.now().minusMonths(6));
        vehicle.setWarrantyEndDate(LocalDate.now().plusMonths(30));
        vehicle.setWarrantyKmLimit(100_000);

        when(vehicleRepository.existsById(VIN)).thenReturn(true);
        when(vehicleRepository.findById(VIN)).thenReturn(Optional.of(vehicle));
        when(vehicleRepository.findByVinForUpdate(VIN)).thenReturn(Optional.of(vehicle));

        WorkshopPersonnel advisor = new WorkshopPersonnel();
        advisor.setId(ADVISOR_ID);
        advisor.setRoleCode("SERVICE_ADVISOR");
        advisor.setLoginUsername("service.advisor");
        advisor.setActive(true);
        WorkshopPersonnel foreman = new WorkshopPersonnel();
        foreman.setId(FOREMAN_ID);
        foreman.setRoleCode("FOREMAN_QC");
        foreman.setLoginUsername("foreman.qc");
        foreman.setActive(true);
        when(personnelRepository.findByIdAndRoleCodeAndActiveTrue(ADVISOR_ID, "SERVICE_ADVISOR"))
                .thenReturn(Optional.of(advisor));
        when(personnelRepository.findByLoginUsernameAndRoleCodeAndActiveTrue("service.advisor", "SERVICE_ADVISOR"))
                .thenReturn(Optional.of(advisor));
        when(personnelRepository.findByIdAndRoleCodeAndActiveTrue(FOREMAN_ID, "FOREMAN_QC"))
                .thenReturn(Optional.of(foreman));
        when(personnelRepository.findFirstByRoleCodeAndActiveTrueOrderByIdAsc("FOREMAN_QC"))
                .thenReturn(Optional.of(foreman));

        when(jobCardRepository.findFirstByVinAndStatusNotInOrderByCreatedAtDesc(anyString(), anyList()))
                .thenReturn(Optional.empty());
        when(jobCardRepository.findFirstByReceptionIdAndStatusNotInOrderByCreatedAtDesc(any(), anyList()))
                .thenReturn(Optional.empty());
        when(jobCardRepository.save(any(JobCard.class))).thenAnswer(inv -> {
            JobCard card = inv.getArgument(0);
            if (card.getId() == null) {
                card.setId(UUID.randomUUID());
            }
            savedCards.put(card.getId(), card);
            return card;
        });
        when(jobCardRepository.findById(any())).thenAnswer(inv -> Optional.ofNullable(savedCards.get(inv.getArgument(0))));
        when(jobCardRepository.findByIdForUpdate(any()))
                .thenAnswer(inv -> Optional.ofNullable(savedCards.get(inv.getArgument(0))));
        when(jobCardRepository.existsById(any())).thenAnswer(inv -> savedCards.containsKey(inv.getArgument(0)));

        when(jobTaskRepository.save(any(JobTask.class))).thenAnswer(inv -> {
            JobTask task = inv.getArgument(0);
            if (task.getId() == null) {
                task.setId(UUID.randomUUID());
            }
            savedTasks.removeIf(existing -> existing.getId().equals(task.getId()));
            savedTasks.add(task);
            return task;
        });
        when(jobTaskRepository.findByJobCardId(any())).thenAnswer(inv -> {
            UUID id = inv.getArgument(0);
            return savedTasks.stream().filter(t -> id.equals(t.getJobCardId())).toList();
        });
        when(jobTaskRepository.findById(any())).thenAnswer(inv -> {
            UUID id = inv.getArgument(0);
            return savedTasks.stream().filter(t -> id.equals(t.getId())).findFirst();
        });
        when(jobTaskRepository.existsByJobCardIdAndTaskName(any(), anyString())).thenReturn(false);

        when(recallCampaignRepository.findByStatus("ACTIVE")).thenReturn(List.of());
        when(quotationRepository.findByJobCardId(any())).thenReturn(List.of());
        when(quotationRepository.findByJobCardIdAndStatus(any(), anyString())).thenReturn(List.of());
        when(quotationRepository.save(any(ServiceQuotation.class))).thenAnswer(inv -> {
            ServiceQuotation q = inv.getArgument(0);
            if (q.getId() == null) {
                q.setId(UUID.randomUUID());
            }
            return q;
        });

        jobCardService = new JobCardService(
                jobCardRepository, appointmentRepository, vehicleRepository, qcRepository,
                quotationRepository, statusHistoryRepository, partsClient,
                new ObjectMapper(), mock(SimpMessagingTemplate.class));
        jobCardService.setRecallDependencies(recallCampaignRepository, recallCampaignVinRepository, jobTaskRepository);
        jobCardService.setWarrantyClaimRepository(warrantyClaimRepository);
        jobCardService.setWarrantyPolicyRepository(warrantyPolicyRepository);
        jobCardService.setWorkshopPersonnelRepository(personnelRepository);
        jobCardService.setReceptionRepository(receptionRepository);
        jobCardService.setServiceRequestItemRepository(requestItemRepository);
        jobCardService.setChangeLogRepository(mock(JobCardChangeLogRepository.class));
        jobCardService.setServiceCatalogDependencies(
                packageRepository, packageOperationRepository, operationRepository, inspectionCatalogService);
        jobCardService.setFinancePaymentVerifier(financePaymentVerifier);

        quotationService = new ServiceQuotationService(
                quotationRepository, jobTaskRepository, jobCardRepository,
                new ObjectMapper(), partsClient, statusHistoryRepository,
                personnelRepository, mock(IdentityCustomerClient.class));
    }

    @Test
    void type1PeriodicMaintenanceWalkInDetectsTypeAndFiltersOperationsByVehicleModel() {
        UUID receptionId = UUID.randomUUID();
        Reception reception = receivedWalkInReception(receptionId);
        when(receptionRepository.findByIdForUpdate(receptionId)).thenReturn(Optional.of(reception));

        ServiceRequestItem pkgItem = new ServiceRequestItem();
        pkgItem.setId(UUID.randomUUID());
        pkgItem.setReceptionId(receptionId);
        pkgItem.setItemType("MAINTENANCE_PACKAGE");
        pkgItem.setItemCode("PKG-10K");
        pkgItem.setNameSnapshot("Bảo dưỡng 10.000 km");
        pkgItem.setApprovalOrigin("IN_PACKAGE");
        pkgItem.setApprovalStatus("NOT_REQUIRED");
        when(requestItemRepository.findByReceptionIdOrderByCreatedAtAscIdAsc(receptionId))
                .thenReturn(List.of(pkgItem));

        UUID pkgId = UUID.randomUUID();
        MaintenancePackage pkg = new MaintenancePackage();
        pkg.setId(pkgId);
        pkg.setCode("PKG-10K");
        pkg.setName("Bảo dưỡng 10.000 km");
        pkg.setActive(true);
        when(packageRepository.findByCodeIgnoreCaseAndActiveTrue("PKG-10K")).thenReturn(Optional.of(pkg));

        ServiceOperation viosOp = operation(UUID.randomUUID(), "OP_VIOS_OIL", "Thay dầu Vios", "VIOS");
        ServiceOperation crossOp = operation(UUID.randomUUID(), "OP_CROSS_OIL", "Thay dầu Cross", "COROLLA-CROSS");
        ServiceOperation genericOp = operation(UUID.randomUUID(), "OP_GENERIC_CHK", "Kiểm tra tổng quát", null);

        MaintenancePackageOperation l1 = link(pkgId, viosOp.getId(), 1);
        MaintenancePackageOperation l2 = link(pkgId, crossOp.getId(), 2);
        MaintenancePackageOperation l3 = link(pkgId, genericOp.getId(), 3);
        when(packageOperationRepository.findByMaintenancePackageIdOrderBySortOrderAscOperationIdAsc(pkgId))
                .thenReturn(List.of(l1, l2, l3));
        when(operationRepository.findAllById(any())).thenReturn(List.of(viosOp, crossOp, genericOp));

        JobCard card = jobCardService.createFromReception(
                receptionId, FOREMAN_ID, "service.advisor").jobCard();

        assertEquals("PERIODIC_MAINTENANCE", card.getServiceType());
        assertEquals(2, savedTasks.size());
        assertTrue(savedTasks.stream().anyMatch(t -> "OP_VIOS_OIL".equals(t.getOperationCode())));
        assertTrue(savedTasks.stream().anyMatch(t -> "OP_GENERIC_CHK".equals(t.getOperationCode())));
        assertTrue(savedTasks.stream().noneMatch(t -> "OP_CROSS_OIL".equals(t.getOperationCode())));
    }

    @Test
    void type2GeneralRepairNormalizesAliasAndRejectsUnknownServiceType() {
        JobCard card = new JobCard();
        card.setVin(VIN);
        card.setCustomerId(CUSTOMER_ID);
        card.setServiceAdvisorId(ADVISOR_ID);
        card.setForemanId(FOREMAN_ID);
        card.setFuelLevel("HALF");
        card.setIntakeOdometer(10_000);
        card.setServiceType("REPAIR");

        JobCard saved = jobCardService.create(card, "service.advisor");
        assertEquals("GENERAL_REPAIR", saved.getServiceType());

        JobCard invalid = new JobCard();
        invalid.setVin(VIN);
        invalid.setCustomerId(CUSTOMER_ID);
        invalid.setServiceType("TOTALLY_UNKNOWN");
        BusinessException ex = assertThrows(BusinessException.class,
                () -> jobCardService.create(invalid, "service.advisor"));
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
        assertEquals("INVALID_SERVICE_TYPE", ex.getCode());
    }

    @Test
    void type3InspectionPackageCreatesDiagnosisTasksEvenDirectlyFromAppointmentWithoutReception() {
        UUID appointmentId = UUID.randomUUID();
        Appointment appointment = new Appointment();
        appointment.setId(appointmentId);
        appointment.setVin(VIN);
        appointment.setCustomerId(CUSTOMER_ID);
        appointment.setStatus("ARRIVED");
        appointment.setServiceType("PACKAGE_INSPECTION");
        appointment.setInspectionPackageCode("BASIC");
        appointment.setInspectionSystemCodes("[\"BRAKE\",\"ENGINE\"]");
        when(appointmentRepository.findByIdForUpdate(appointmentId)).thenReturn(Optional.of(appointment));
        when(jobCardRepository.findByAppointmentId(appointmentId)).thenReturn(Optional.empty());
        when(receptionRepository.findFirstByAppointmentIdAndStatusNotOrderByCreatedAtDesc(appointmentId, "CANCELLED"))
                .thenReturn(Optional.empty());

        when(inspectionCatalogService.quote(anyString(), any()))
                .thenReturn(new InspectionPackageQuoteResponse(
                        "BASIC", 2, new BigDecimal("300000"), BigDecimal.ZERO,
                        BigDecimal.ZERO, new BigDecimal("300000"), "WAIVED_IF_REPAIR"));
        InspectionGroup brake = new InspectionGroup();
        brake.setCode("BRAKE");
        brake.setName("Hệ thống phanh");
        InspectionGroup engine = new InspectionGroup();
        engine.setCode("ENGINE");
        engine.setName("Động cơ");
        when(inspectionCatalogService.listGroups()).thenReturn(List.of(brake, engine));

        JobCard payload = new JobCard();
        payload.setServiceAdvisorId(ADVISOR_ID);
        payload.setForemanId(FOREMAN_ID);
        payload.setFuelLevel("FULL");
        payload.setIntakeOdometer(10_500);

        JobCard saved = jobCardService.createFromAppointment(appointmentId, payload, "service.advisor");

        assertEquals("INSPECTION_PACKAGE", saved.getServiceType());
        assertEquals("BASIC", saved.getInspectionPackageCode());
        assertEquals(new BigDecimal("300000"), saved.getInspectionFeePayable());
        assertEquals(2, savedTasks.size());
        assertTrue(savedTasks.stream().allMatch(t -> "DIAGNOSIS".equals(t.getTaskType())
                && "INSPECTION_PACKAGE".equals(t.getSourceType())));
    }

    @Test
    void type4WarrantyNormalizesAliasExcludesWarrantyPartsFromQuotationAndCompletesZeroDongWithoutFinance() {
        WarrantyPolicy policy = new WarrantyPolicy();
        policy.setModelCode("VIOS");
        policy.setWarrantyMonths(36);
        policy.setWarrantyKmLimit(100_000);
        policy.setActive(true);
        when(warrantyPolicyRepository.findByModelCodeIgnoreCaseAndActiveTrue("VIOS"))
                .thenReturn(Optional.of(policy));

        WarrantyClaim claim = new WarrantyClaim();
        claim.setId(501L);
        claim.setVin(VIN);
        claim.setStatus("APPROVED");
        claim.setIssueDescription("Lỗi cảm biến ABS");
        when(warrantyClaimRepository.findOpenByVinForUpdate(anyString(), anyList())).thenReturn(List.of(claim));
        when(warrantyClaimRepository.findByIdForUpdate(501L)).thenReturn(Optional.of(claim));
        when(warrantyClaimRepository.save(any(WarrantyClaim.class))).thenAnswer(inv -> inv.getArgument(0));

        JobCard card = new JobCard();
        card.setVin(VIN);
        card.setCustomerId(CUSTOMER_ID);
        card.setServiceAdvisorId(ADVISOR_ID);
        card.setForemanId(FOREMAN_ID);
        card.setFuelLevel("FULL");
        card.setIntakeOdometer(10_000);
        card.setServiceType("WARRANTY");

        JobCard saved = jobCardService.create(card, "service.advisor");
        assertEquals("WARRANTY_CLAIM", saved.getServiceType());
        assertEquals("WARRANTY_ONLY", saved.getBillingMode());
        assertEquals(1, savedTasks.size());
        JobTask warrantyTask = savedTasks.get(0);
        assertEquals("WARRANTY", warrantyTask.getBillingParty());

        // Add a 0-dong DIAGNOSIS task (billingParty=CUSTOMER) — should NOT break isPolicyOnly 0-dong flow!
        JobTask diag = new JobTask();
        diag.setId(UUID.randomUUID());
        diag.setJobCardId(saved.getId());
        diag.setTaskName("Chẩn đoán lỗi ABS");
        diag.setTaskType("DIAGNOSIS");
        diag.setBillingParty("CUSTOMER");
        diag.setApprovalStatus("NOT_REQUIRED");
        diag.setStandardLaborHours(BigDecimal.ZERO);
        diag.setHourlyRate(BigDecimal.ZERO);
        diag.setStatus("FINISHED");
        savedTasks.add(diag);

        // Quotation containing a part linked to the WARRANTY task must charge 0 VND to customer
        when(partsClient.getPartCatalogItem("PT-ABS-01")).thenReturn(
                new PartsCatalogItemDTO(UUID.randomUUID(), "PT-ABS-01", "Cảm biến ABS",
                        new BigDecimal("1500000"), "ACTIVE"));
        QuotationPart warrantyPart = new QuotationPart();
        warrantyPart.setPartNumber("PT-ABS-01");
        warrantyPart.setQuantity(1);
        warrantyPart.setTaskId(warrantyTask.getId());
        GenerateQuotationRequest quoteReq = new GenerateQuotationRequest();
        quoteReq.setParts(List.of(warrantyPart));
        quoteReq.setTaxRate(new BigDecimal("0.10"));
        ServiceQuotation quotation = quotationService.generate(saved.getId(), quoteReq);
        assertEquals(new BigDecimal("0.00"), quotation.getTotalPartsCost());
        assertEquals(new BigDecimal("0.00"), quotation.getGrandTotal());

        // Checkout & Handover 0 VND without calling FinancePaymentVerifier
        saved.setStatus("QC_PASSED");
        QcInspection qc = new QcInspection();
        qc.setResult("PASSED");
        when(qcRepository.findByJobCardIdOrderByInspectedAtDescIdDesc(saved.getId())).thenReturn(List.of(qc));

        InvoiceDTO invoice = jobCardService.checkout(saved.getId(), "service.advisor");
        assertEquals(new BigDecimal("0.00"), invoice.totalAmount());
        assertEquals("PAYMENT_PENDING", saved.getStatus());

        JobCard completed = jobCardService.handover(saved.getId(), "service.advisor");
        assertEquals("COMPLETED", completed.getStatus());
        assertEquals("COMPLETED", claim.getStatus());
        verify(financePaymentVerifier, never()).requirePaid(anyString(), any(), any());
    }

    @Test
    void type5RecallNormalizesAliasAndCompletesZeroDongWithoutFinance() {
        UUID campaignId = UUID.randomUUID();
        UUID campaignVinId = UUID.randomUUID();
        RecallCampaignEntity campaign = new RecallCampaignEntity();
        campaign.setId(campaignId);
        campaign.setStatus("ACTIVE");
        campaign.setDefaultTaskName("Triệu hồi bơm nhiên liệu");
        campaign.setLaborHours(new BigDecimal("1.50"));

        RecallCampaignVin campaignVin = new RecallCampaignVin();
        campaignVin.setId(campaignVinId);
        campaignVin.setCampaignId(campaignId);
        campaignVin.setVin(VIN);
        campaignVin.setResolved(false);

        when(recallCampaignRepository.findByStatus("ACTIVE")).thenReturn(List.of(campaign));
        when(recallCampaignRepository.findById(campaignId)).thenReturn(Optional.of(campaign));
        when(recallCampaignVinRepository.findByVinAndResolvedFalseAndCampaignIdIn(VIN, List.of(campaignId)))
                .thenReturn(List.of(campaignVin));
        when(recallCampaignVinRepository.findByIdForUpdate(campaignVinId)).thenReturn(Optional.of(campaignVin));

        JobCard card = new JobCard();
        card.setVin(VIN);
        card.setCustomerId(CUSTOMER_ID);
        card.setServiceAdvisorId(ADVISOR_ID);
        card.setForemanId(FOREMAN_ID);
        card.setFuelLevel("QUARTER");
        card.setIntakeOdometer(10_000);
        card.setServiceType("RECALL");

        JobCard saved = jobCardService.create(card, "service.advisor");
        assertEquals("RECALL_SERVICE", saved.getServiceType());
        assertEquals("RECALL_ONLY", saved.getBillingMode());
        assertEquals(1, savedTasks.size());
        assertEquals("RECALL", savedTasks.get(0).getBillingParty());

        saved.setStatus("QC_PASSED");
        InvoiceDTO invoice = jobCardService.checkout(saved.getId(), "service.advisor");
        assertEquals(new BigDecimal("0.00"), invoice.totalAmount());

        JobCard completed = jobCardService.handover(saved.getId(), "service.advisor");
        assertEquals("COMPLETED", completed.getStatus());
        assertTrue(campaignVin.isResolved());
        assertEquals("COMPLETED", campaignVin.getCompletionStatus());
        verify(financePaymentVerifier, never()).requirePaid(anyString(), any(), any());
    }

    private Reception receivedWalkInReception(UUID id) {
        Reception reception = new Reception();
        reception.setId(id);
        reception.setReceptionType("WALK_IN");
        reception.setVin(VIN);
        reception.setCustomerId(CUSTOMER_ID);
        reception.setStatus("RECEIVED");
        reception.setOdometerAtReception(10_000);
        reception.setFuelLevel("HALF");
        reception.setCreatedBy("service.advisor");
        reception.setCreatedAt(LocalDateTime.now());
        return reception;
    }

    private ServiceOperation operation(UUID id, String code, String name, String model) {
        ServiceOperation op = new ServiceOperation();
        op.setId(id);
        op.setOperationCode(code);
        op.setName(name);
        op.setModel(model);
        op.setStandardLaborHours(new BigDecimal("1.00"));
        op.setDefaultHourlyRate(new BigDecimal("350000"));
        op.setActive(true);
        return op;
    }

    private MaintenancePackageOperation link(UUID pkgId, UUID opId, int order) {
        MaintenancePackageOperation link = new MaintenancePackageOperation();
        link.setMaintenancePackageId(pkgId);
        link.setOperationId(opId);
        link.setSortOrder(order);
        return link;
    }
}
