package com.mekong.workshop.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.dto.InvoiceDTO;
import com.mekong.workshop.dto.JobCardUpdateRequest;
import com.mekong.workshop.dto.ReceptionItemCreateRequest;
import com.mekong.workshop.dto.ReceptionReceiveRequest;
import com.mekong.workshop.dto.ServiceBayAvailabilityDTO;
import com.mekong.workshop.entity.Appointment;
import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.entity.QcInspection;
import com.mekong.workshop.entity.Reception;
import com.mekong.workshop.entity.ServiceOperation;
import com.mekong.workshop.entity.ServiceQuotation;
import com.mekong.workshop.entity.ServiceRequestItem;
import com.mekong.workshop.entity.WorkshopPersonnel;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.repository.AppointmentHistoryRepository;
import com.mekong.workshop.repository.AppointmentItemRepository;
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
import com.mekong.workshop.repository.ReceptionIntakePhotoRepository;
import com.mekong.workshop.repository.ReceptionRepository;
import com.mekong.workshop.repository.ReceptionStatusHistoryRepository;
import com.mekong.workshop.repository.ServiceBayRepository;
import com.mekong.workshop.repository.ServiceOperationRepository;
import com.mekong.workshop.repository.ServiceQuotationRepository;
import com.mekong.workshop.repository.ServiceRequestItemRepository;
import com.mekong.workshop.repository.WorkshopPersonnelRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Unit test bao phủ 3 lỗi E2E thực tế trên server:
 * 1) Chống nhân đôi hạng mục & tự tra giờ công catalog (kể cả hạng mục ghép như "Thay dầu máy & lọc dầu").
 * 2) Nhất quán gate Báo giá ↔ Thi công/QC ↔ Quyết toán (chặn thi công/QC khi chưa có báo giá duyệt, miễn cho policy 0đ / gói).
 * 3) Ràng buộc số km tiếp nhận >= current_mileage & >= appointment.mileage_milestone + đồng bộ ngược current_mileage.
 */
class E2eServerBugFixesTest {

    private static final String VIN = "MHFBA3CD000990011";
    private static final UUID CUSTOMER_ID = UUID.fromString("11111111-1111-4111-8111-111111111201");
    private static final UUID ADVISOR_ID = UUID.fromString("11111111-1111-4111-8111-111111111106");
    private static final UUID FOREMAN_ID = UUID.fromString("11111111-1111-4111-8111-111111111107");
    private static final UUID TECH_ID = UUID.fromString("11111111-1111-4111-8111-111111111108");

    private JobCardRepository jobCardRepository;
    private AppointmentRepository appointmentRepository;
    private AppointmentHistoryRepository appointmentHistoryRepository;
    private AppointmentItemRepository appointmentItemRepository;
    private CustomerVehicleRepository customerVehicleRepository;
    private QcInspectionRepository qcInspectionRepository;
    private ServiceQuotationRepository serviceQuotationRepository;
    private JobCardStatusHistoryRepository statusHistoryRepository;
    private JobCardChangeLogRepository changeLogRepository;
    private JobTaskRepository jobTaskRepository;
    private ReceptionRepository receptionRepository;
    private ReceptionStatusHistoryRepository receptionHistoryRepository;
    private ReceptionIntakePhotoRepository receptionPhotoRepository;
    private ServiceRequestItemRepository requestItemRepository;
    private MaintenancePackageRepository packageRepository;
    private MaintenancePackageOperationRepository packageOperationRepository;
    private ServiceOperationRepository operationRepository;
    private WorkshopPersonnelRepository personnelRepository;
    private ServiceBayRepository serviceBayRepository;
    private ResourceAvailabilityService resourceAvailabilityService;
    private PartsClient partsClient;
    private SimpMessagingTemplate messagingTemplate;
    private RecallCampaignRepository recallCampaignRepository;
    private RecallCampaignVinRepository recallCampaignVinRepository;
    private ObjectMapper objectMapper;

    private ReceptionService receptionService;
    private JobCardService jobCardService;
    private JobTaskService jobTaskService;
    private QcInspectionService qcInspectionService;

    @BeforeEach
    void setUp() {
        jobCardRepository = mock(JobCardRepository.class);
        appointmentRepository = mock(AppointmentRepository.class);
        appointmentHistoryRepository = mock(AppointmentHistoryRepository.class);
        appointmentItemRepository = mock(AppointmentItemRepository.class);
        customerVehicleRepository = mock(CustomerVehicleRepository.class);
        qcInspectionRepository = mock(QcInspectionRepository.class);
        serviceQuotationRepository = mock(ServiceQuotationRepository.class);
        statusHistoryRepository = mock(JobCardStatusHistoryRepository.class);
        changeLogRepository = mock(JobCardChangeLogRepository.class);
        jobTaskRepository = mock(JobTaskRepository.class);
        receptionRepository = mock(ReceptionRepository.class);
        receptionHistoryRepository = mock(ReceptionStatusHistoryRepository.class);
        receptionPhotoRepository = mock(ReceptionIntakePhotoRepository.class);
        requestItemRepository = mock(ServiceRequestItemRepository.class);
        packageRepository = mock(MaintenancePackageRepository.class);
        packageOperationRepository = mock(MaintenancePackageOperationRepository.class);
        operationRepository = mock(ServiceOperationRepository.class);
        personnelRepository = mock(WorkshopPersonnelRepository.class);
        serviceBayRepository = mock(ServiceBayRepository.class);
        resourceAvailabilityService = mock(ResourceAvailabilityService.class);
        partsClient = mock(PartsClient.class);
        messagingTemplate = mock(SimpMessagingTemplate.class);
        recallCampaignRepository = mock(RecallCampaignRepository.class);
        recallCampaignVinRepository = mock(RecallCampaignVinRepository.class);
        objectMapper = new ObjectMapper();

        receptionService = new ReceptionService(
                appointmentRepository, appointmentHistoryRepository, appointmentItemRepository,
                customerVehicleRepository, receptionRepository, receptionHistoryRepository,
                requestItemRepository, receptionPhotoRepository, packageRepository,
                operationRepository, resourceAvailabilityService, objectMapper);
        receptionService.setJobCardRepository(jobCardRepository);

        jobCardService = new JobCardService(
                jobCardRepository, appointmentRepository, customerVehicleRepository,
                qcInspectionRepository, serviceQuotationRepository, statusHistoryRepository,
                partsClient, objectMapper, messagingTemplate);
        jobCardService.setRecallDependencies(recallCampaignRepository, recallCampaignVinRepository, jobTaskRepository);
        jobCardService.setReceptionRepository(receptionRepository);
        jobCardService.setServiceRequestItemRepository(requestItemRepository);
        jobCardService.setChangeLogRepository(changeLogRepository);
        jobCardService.setWorkshopPersonnelRepository(personnelRepository);
        jobCardService.setServiceCatalogDependencies(
                packageRepository, packageOperationRepository, operationRepository, null);

        jobTaskService = new JobTaskService(
                jobTaskRepository, jobCardRepository, customerVehicleRepository,
                changeLogRepository, serviceQuotationRepository, serviceBayRepository,
                personnelRepository, operationRepository, messagingTemplate);
        jobTaskService.setJobCardService(jobCardService);
        jobTaskService.setStatusHistoryRepository(statusHistoryRepository);

        qcInspectionService = new QcInspectionService(
                qcInspectionRepository, jobCardRepository, jobTaskRepository,
                jobCardService, personnelRepository, messagingTemplate);

        when(resourceAvailabilityService.getServiceBays()).thenReturn(List.of(
                new ServiceBayAvailabilityDTO((short) 1, "BAY-01", true, "AVAILABLE")));
        when(receptionPhotoRepository.findByReceptionIdOrderByCreatedAtAscIdAsc(any())).thenReturn(List.of());
    }

    // =========================================================================
    // BUG 1: Duplicate items & missing labor hours Reception -> JobCard
    // =========================================================================

    @Test
    void receptionAddItemIsIdempotentForDuplicateActiveFreeformItem() {
        UUID receptionId = UUID.randomUUID();
        Reception reception = openReception(receptionId, null);
        CustomerVehicle vehicle = vehicle(12_000);
        ServiceRequestItem existing = new ServiceRequestItem();
        existing.setId(UUID.randomUUID());
        existing.setReceptionId(receptionId);
        existing.setItemType("REPAIR");
        existing.setNameSnapshot("Thay dầu máy & lọc dầu");
        existing.setApprovalStatus("PENDING_APPROVAL");

        when(receptionRepository.findByIdForUpdate(receptionId)).thenReturn(Optional.of(reception));
        when(customerVehicleRepository.findById(VIN)).thenReturn(Optional.of(vehicle));
        when(requestItemRepository.findByReceptionIdOrderByCreatedAtAscIdAsc(receptionId))
                .thenReturn(List.of(existing));

        receptionService.addItem(
                receptionId,
                new ReceptionItemCreateRequest("REPAIR", null, "  Thay  dầu máy & lọc dầu ", "Thay định kỳ"),
                staffAuth("SERVICE_ADVISOR"));

        verify(requestItemRepository, never()).save(any(ServiceRequestItem.class));
    }

    @Test
    void createFromReceptionDeduplicatesItemsAndResolvesCompoundOilAndFilterLaborPricing() {
        UUID receptionId = UUID.randomUUID();
        Reception reception = receivedReception(receptionId, 15_000, null);
        reception.setPreliminarySymptoms("Xe đến kỳ thay dầu");
        CustomerVehicle vehicle = vehicle(12_000);

        ServiceRequestItem duplicate1 = new ServiceRequestItem();
        duplicate1.setId(UUID.randomUUID());
        duplicate1.setReceptionId(receptionId);
        duplicate1.setItemType("REPAIR");
        duplicate1.setNameSnapshot("Thay dầu máy & lọc dầu");
        duplicate1.setApprovalStatus("ACCEPTED");

        ServiceRequestItem duplicate2 = new ServiceRequestItem();
        duplicate2.setId(UUID.randomUUID());
        duplicate2.setReceptionId(receptionId);
        duplicate2.setItemType("REPAIR");
        duplicate2.setNameSnapshot("  thay dau may & loc dau  ");
        duplicate2.setApprovalStatus("PENDING_APPROVAL");

        ServiceOperation oilChange = operation("OIL_CHANGE", "Thay dầu động cơ", "0.50", "350000.00");
        ServiceOperation oilFilter = operation("OIL_FILTER_REPLACEMENT", "Thay lọc dầu", "0.20", "350000.00");

        when(receptionRepository.findByIdForUpdate(receptionId)).thenReturn(Optional.of(reception));
        when(customerVehicleRepository.existsById(VIN)).thenReturn(true);
        when(customerVehicleRepository.findById(VIN)).thenReturn(Optional.of(vehicle));
        when(customerVehicleRepository.findByVinForUpdate(VIN)).thenReturn(Optional.of(vehicle));
        when(requestItemRepository.findByReceptionIdOrderByCreatedAtAscIdAsc(receptionId))
                .thenReturn(List.of(duplicate1, duplicate2));
        when(operationRepository.findActiveOperationsForModel("VIOS"))
                .thenReturn(List.of(oilChange, oilFilter));
        stubPersonnelAndSaves();

        List<JobTask> savedTasks = new ArrayList<>();
        when(jobTaskRepository.save(any(JobTask.class))).thenAnswer(inv -> {
            JobTask saved = inv.getArgument(0);
            if (saved.getId() == null) {
                saved.setId(UUID.randomUUID());
            }
            savedTasks.add(saved);
            return saved;
        });

        jobCardService.createFromReception(receptionId, null, "service.advisor");

        List<JobTask> repairTasks = savedTasks.stream()
                .filter(task -> "REPAIR".equals(task.getTaskType()))
                .toList();
        assertEquals(1, repairTasks.size(), "Phải khử trùng 2 hạng mục giống nhau thành đúng 1 JobTask");
        JobTask oilTask = repairTasks.get(0);
        assertEquals("OIL_CHANGE", oilTask.getOperationCode());
        assertEquals(new BigDecimal("0.70"), oilTask.getStandardLaborHours());
        assertEquals(new BigDecimal("350000.00"), oilTask.getHourlyRate());
        assertEquals("APPROVED", oilTask.getApprovalStatus());
    }

    @Test
    void createFromReceptionKeepsZeroPricingWhenCompoundItemHasUnmatchedSegment() {
        UUID receptionId = UUID.randomUUID();
        Reception reception = receivedReception(receptionId, 15_000, null);
        reception.setPreliminarySymptoms("Kiểm tra tổng thể");
        CustomerVehicle vehicle = vehicle(12_000);

        ServiceRequestItem partial = new ServiceRequestItem();
        partial.setId(UUID.randomUUID());
        partial.setReceptionId(receptionId);
        partial.setItemType("REPAIR");
        partial.setNameSnapshot("Thay dầu máy & đánh bóng đèn pha");
        partial.setApprovalStatus("ACCEPTED");

        ServiceOperation oilChange = operation("OIL_CHANGE", "Thay dầu động cơ", "0.50", "350000.00");

        when(receptionRepository.findByIdForUpdate(receptionId)).thenReturn(Optional.of(reception));
        when(customerVehicleRepository.existsById(VIN)).thenReturn(true);
        when(customerVehicleRepository.findById(VIN)).thenReturn(Optional.of(vehicle));
        when(customerVehicleRepository.findByVinForUpdate(VIN)).thenReturn(Optional.of(vehicle));
        when(requestItemRepository.findByReceptionIdOrderByCreatedAtAscIdAsc(receptionId))
                .thenReturn(List.of(partial));
        when(operationRepository.findActiveOperationsForModel("VIOS"))
                .thenReturn(List.of(oilChange));
        stubPersonnelAndSaves();

        List<JobTask> savedTasks = new ArrayList<>();
        when(jobTaskRepository.save(any(JobTask.class))).thenAnswer(inv -> {
            JobTask saved = inv.getArgument(0);
            savedTasks.add(saved);
            return saved;
        });

        jobCardService.createFromReception(receptionId, null, "service.advisor");

        JobTask repairTask = savedTasks.stream()
                .filter(task -> "REPAIR".equals(task.getTaskType()))
                .findFirst().orElseThrow();
        assertNull(repairTask.getOperationCode());
        assertEquals(BigDecimal.ZERO, repairTask.getStandardLaborHours());
        assertEquals(BigDecimal.ZERO, repairTask.getHourlyRate());
    }

    // =========================================================================
    // BUG 2: Consistent Quotation gate across Execution, QC, and Checkout
    // =========================================================================

    @Test
    void blocksRepairExecutionAndQcPassWithoutApprovedQuotationWhileAllowingDiagnosis() {
        UUID jobCardId = UUID.randomUUID();
        JobCard card = new JobCard();
        card.setId(jobCardId);
        card.setJobCardNumber("JC-2026-0099");
        card.setVin(VIN);
        card.setCustomerId(CUSTOMER_ID);
        card.setServiceType("GENERAL_REPAIR");
        card.setBillingMode("CUSTOMER_PAY");
        card.setStatus("INTAKE");

        JobTask diagnosis = new JobTask();
        diagnosis.setId(UUID.randomUUID());
        diagnosis.setJobCardId(jobCardId);
        diagnosis.setTaskName("Kiểm tra và chẩn đoán");
        diagnosis.setTaskType("DIAGNOSIS");
        diagnosis.setBillingParty("CUSTOMER");
        diagnosis.setApprovalStatus("NOT_REQUIRED");
        diagnosis.setStatus("DISPATCHED");
        diagnosis.setTechnicianId(TECH_ID);
        diagnosis.setBayId((short) 1);

        JobTask repair = new JobTask();
        repair.setId(UUID.randomUUID());
        repair.setJobCardId(jobCardId);
        repair.setTaskName("Thay má phanh trước");
        repair.setTaskType("REPAIR");
        repair.setBillingParty("CUSTOMER");
        repair.setApprovalStatus("APPROVED");
        repair.setStandardLaborHours(new BigDecimal("1.00"));
        repair.setHourlyRate(new BigDecimal("350000.00"));
        repair.setStatus("DISPATCHED");
        repair.setTechnicianId(TECH_ID);
        repair.setBayId((short) 1);

        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(jobCardRepository.findById(jobCardId)).thenReturn(Optional.of(card));
        when(jobCardRepository.save(any(JobCard.class))).thenAnswer(inv -> inv.getArgument(0));
        when(jobTaskRepository.findByIdForUpdate(diagnosis.getId())).thenReturn(Optional.of(diagnosis));
        when(jobTaskRepository.findByIdForUpdate(repair.getId())).thenReturn(Optional.of(repair));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(diagnosis, repair));
        when(jobTaskRepository.save(any(JobTask.class))).thenAnswer(inv -> inv.getArgument(0));
        when(serviceQuotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of());
        when(serviceQuotationRepository.findByJobCardIdAndStatus(jobCardId, "APPROVED")).thenReturn(List.of());
        when(personnelRepository.findByLoginUsername("foreman.qc"))
                .thenReturn(Optional.of(new WorkshopPersonnel(FOREMAN_ID, "Quản đốc", "FOREMAN_QC", "foreman.qc")));

        // 1) Task DIAGNOSIS được phép chạy trước khi lập báo giá và chỉ đẩy Job Card sang INSPECTING
        JobTask startedDiag = jobTaskService.updateStatus(
                jobCardId, diagnosis.getId(), "IN_PROGRESS", staffAuth("FOREMAN_QC"));
        assertEquals("IN_PROGRESS", startedDiag.getStatus());
        assertEquals("INSPECTING", card.getStatus());

        JobTask finishedDiag = jobTaskService.updateStatus(
                jobCardId, diagnosis.getId(), "FINISHED", staffAuth("FOREMAN_QC"));
        assertEquals("FINISHED", finishedDiag.getStatus());
        assertEquals("INSPECTING", card.getStatus());

        // 2) Task REPAIR tính phí khách hàng BỊ CHẶN khi chưa có báo giá APPROVED
        BusinessException startBlocked = assertThrows(BusinessException.class,
                () -> jobTaskService.updateStatus(jobCardId, repair.getId(), "IN_PROGRESS", staffAuth("FOREMAN_QC")));
        assertEquals(HttpStatus.CONFLICT, startBlocked.getStatus());
        assertEquals("QUOTATION_NOT_APPROVED", startBlocked.getCode());

        // 3) Chấm QC PASSED khi chưa có báo giá APPROVED cũng BỊ CHẶN trước khi lưu QcInspection
        card.setStatus("QC_PENDING");
        repair.setStatus("FINISHED");
        QcInspection qc = new QcInspection();
        qc.setJobCardId(jobCardId);
        qc.setResult("PASSED");

        BusinessException qcBlocked = assertThrows(BusinessException.class,
                () -> qcInspectionService.create(qc, staffAuth("FOREMAN_QC")));
        assertEquals(HttpStatus.CONFLICT, qcBlocked.getStatus());
        assertEquals("QUOTATION_NOT_APPROVED", qcBlocked.getCode());
        verify(qcInspectionRepository, never()).save(any());
    }

    @Test
    void policyOnlyZeroVndJobCardPassesExecutionQcAndCheckoutWithoutQuotation() {
        UUID jobCardId = UUID.randomUUID();
        JobCard card = new JobCard();
        card.setId(jobCardId);
        card.setJobCardNumber("JC-RECALL-001");
        card.setVin(VIN);
        card.setCustomerId(CUSTOMER_ID);
        card.setServiceType("RECALL_SERVICE");
        card.setBillingMode("RECALL_ONLY");
        card.setStatus("CUSTOMER_APPROVED");

        JobTask recallTask = new JobTask();
        recallTask.setId(UUID.randomUUID());
        recallTask.setJobCardId(jobCardId);
        recallTask.setTaskName("Triệu hồi thay túi khí");
        recallTask.setTaskType("RECALL");
        recallTask.setBillingParty("RECALL");
        recallTask.setApprovalStatus("NOT_REQUIRED");
        recallTask.setStatus("DISPATCHED");
        recallTask.setTechnicianId(TECH_ID);
        recallTask.setBayId((short) 1);

        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(jobCardRepository.findById(jobCardId)).thenReturn(Optional.of(card));
        when(jobCardRepository.save(any(JobCard.class))).thenAnswer(inv -> inv.getArgument(0));
        when(jobTaskRepository.findByIdForUpdate(recallTask.getId())).thenReturn(Optional.of(recallTask));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(recallTask));
        when(jobTaskRepository.save(any(JobTask.class))).thenAnswer(inv -> inv.getArgument(0));
        when(serviceQuotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of());
        when(personnelRepository.findByLoginUsername("foreman.qc"))
                .thenReturn(Optional.of(new WorkshopPersonnel(FOREMAN_ID, "Quản đốc", "FOREMAN_QC", "foreman.qc")));
        when(qcInspectionRepository.save(any(QcInspection.class))).thenAnswer(inv -> inv.getArgument(0));

        jobTaskService.updateStatus(jobCardId, recallTask.getId(), "IN_PROGRESS", staffAuth("FOREMAN_QC"));
        assertEquals("IN_PROGRESS", card.getStatus());

        jobTaskService.updateStatus(jobCardId, recallTask.getId(), "FINISHED", staffAuth("FOREMAN_QC"));
        assertEquals("QC_PENDING", card.getStatus());

        QcInspection qc = new QcInspection();
        qc.setJobCardId(jobCardId);
        qc.setResult("PASSED");
        qcInspectionService.create(qc, staffAuth("FOREMAN_QC"));
        assertEquals("QC_PASSED", card.getStatus());

        InvoiceDTO invoice = jobCardService.checkout(jobCardId, "service.advisor");
        assertEquals(new BigDecimal("0.00"), invoice.totalAmount());
        assertEquals("PAYMENT_PENDING", card.getStatus());
    }

    // =========================================================================
    // BUG 3: Odometer validation & upward sync on Reception and JobCard
    // =========================================================================

    @Test
    void receptionReceiveRejectsOdometerBelowVehicleMileageOrAppointmentMilestone() {
        UUID receptionId = UUID.randomUUID();
        UUID appointmentId = UUID.randomUUID();
        Reception reception = openReception(receptionId, appointmentId);
        CustomerVehicle vehicle = vehicle(15_000);
        Appointment appointment = new Appointment();
        appointment.setId(appointmentId);
        appointment.setMileageMilestone(20_000);

        when(receptionRepository.findByIdForUpdate(receptionId)).thenReturn(Optional.of(reception));
        when(customerVehicleRepository.findByVinForUpdate(VIN)).thenReturn(Optional.of(vehicle));
        when(appointmentRepository.findById(appointmentId)).thenReturn(Optional.of(appointment));

        BusinessException belowVehicle = assertThrows(BusinessException.class,
                () -> receptionService.receive(receptionId, receiveRequest(14_000), staffAuth("SERVICE_ADVISOR")));
        assertEquals(HttpStatus.BAD_REQUEST, belowVehicle.getStatus());
        assertEquals("INVALID_RECEPTION_ODOMETER", belowVehicle.getCode());
        assertTrue(belowVehicle.getMessage().contains("20000"));

        BusinessException belowAppointment = assertThrows(BusinessException.class,
                () -> receptionService.receive(receptionId, receiveRequest(18_000), staffAuth("SERVICE_ADVISOR")));
        assertEquals(HttpStatus.BAD_REQUEST, belowAppointment.getStatus());
        assertEquals("INVALID_RECEPTION_ODOMETER", belowAppointment.getCode());
        assertTrue(belowAppointment.getMessage().contains("20000"));
        verify(customerVehicleRepository, never()).save(any());
    }

    @Test
    void receptionReceiveUpdatesVehicleCurrentMileageUpwardOnly() {
        UUID receptionId = UUID.randomUUID();
        Reception reception = openReception(receptionId, null);
        CustomerVehicle vehicle = vehicle(15_000);
        ServiceRequestItem item = new ServiceRequestItem();
        item.setApprovalStatus("PENDING_APPROVAL");

        when(receptionRepository.findByIdForUpdate(receptionId)).thenReturn(Optional.of(reception));
        when(customerVehicleRepository.findByVinForUpdate(VIN)).thenReturn(Optional.of(vehicle));
        when(requestItemRepository.findByReceptionIdOrderByCreatedAtAscIdAsc(receptionId)).thenReturn(List.of(item));
        when(receptionRepository.saveAndFlush(any(Reception.class))).thenAnswer(inv -> inv.getArgument(0));

        receptionService.receive(receptionId, receiveRequest(18_500), staffAuth("SERVICE_ADVISOR"));

        assertEquals(18_500, vehicle.getCurrentMileage());
        verify(customerVehicleRepository, times(1)).save(vehicle);
    }

    @Test
    void jobCardUpdateDetailsRejectsOdometerBelowMinimumAndSyncsUpward() {
        UUID jobCardId = UUID.randomUUID();
        UUID appointmentId = UUID.randomUUID();
        JobCard card = new JobCard();
        card.setId(jobCardId);
        card.setVin(VIN);
        card.setAppointmentId(appointmentId);
        card.setStatus("INTAKE");
        card.setIntakeOdometer(20_000);

        CustomerVehicle vehicle = vehicle(20_000);
        Appointment appointment = new Appointment();
        appointment.setId(appointmentId);
        appointment.setMileageMilestone(25_000);

        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(customerVehicleRepository.findByVinForUpdate(VIN)).thenReturn(Optional.of(vehicle));
        when(appointmentRepository.findById(appointmentId)).thenReturn(Optional.of(appointment));
        when(jobCardRepository.save(any(JobCard.class))).thenAnswer(inv -> inv.getArgument(0));

        BusinessException tooLow = assertThrows(BusinessException.class,
                () -> jobCardService.updateDetails(
                        jobCardId,
                        new JobCardUpdateRequest(null, 24_000, null, null, null, null),
                        "service.advisor"));
        assertEquals(HttpStatus.BAD_REQUEST, tooLow.getStatus());
        assertEquals("JOB_CARD_ODOMETER_INVALID", tooLow.getCode());
        assertTrue(tooLow.getMessage().contains("25000"));

        JobCard updated = jobCardService.updateDetails(
                jobCardId,
                new JobCardUpdateRequest(null, 26_200, null, null, null, null),
                "service.advisor");
        assertEquals(26_200, updated.getIntakeOdometer());
        assertEquals(26_200, vehicle.getCurrentMileage());
        verify(customerVehicleRepository).save(vehicle);
    }

    private Reception openReception(UUID id, UUID appointmentId) {
        Reception reception = new Reception();
        reception.setId(id);
        reception.setReceptionCode("REC-20261219-00000001");
        reception.setReceptionType(appointmentId == null ? "WALK_IN" : "APPOINTMENT");
        reception.setAppointmentId(appointmentId);
        reception.setVin(VIN);
        reception.setCustomerId(CUSTOMER_ID);
        reception.setStatus("CHECKING");
        reception.setExteriorChecklist("[]");
        reception.setCreatedBy("service.advisor");
        reception.setCreatedAt(LocalDateTime.now());
        reception.setUpdatedAt(LocalDateTime.now());
        return reception;
    }

    private Reception receivedReception(UUID id, int odometer, UUID appointmentId) {
        Reception reception = openReception(id, appointmentId);
        reception.setStatus("RECEIVED");
        reception.setOdometerAtReception(odometer);
        reception.setFuelLevel("HALF");
        return reception;
    }

    private ReceptionReceiveRequest receiveRequest(int odometer) {
        return new ReceptionReceiveRequest(
                "Nguyễn Văn An", odometer, "HALF",
                List.of("Thân xe nguyên vẹn"), null, null, false, null, true);
    }

    private CustomerVehicle vehicle(int currentMileage) {
        CustomerVehicle vehicle = new CustomerVehicle();
        vehicle.setVin(VIN);
        vehicle.setCustomerId(CUSTOMER_ID);
        vehicle.setLicensePlate("60A99011");
        vehicle.setModelCode("VIOS");
        vehicle.setCurrentMileage(currentMileage);
        return vehicle;
    }

    private ServiceOperation operation(String code, String name, String hours, String rate) {
        ServiceOperation operation = new ServiceOperation();
        operation.setId(UUID.randomUUID());
        operation.setOperationCode(code);
        operation.setName(name);
        operation.setStandardLaborHours(new BigDecimal(hours));
        operation.setDefaultHourlyRate(new BigDecimal(rate));
        operation.setActive(true);
        return operation;
    }

    private void stubPersonnelAndSaves() {
        WorkshopPersonnel advisor = new WorkshopPersonnel(ADVISOR_ID, "Cố vấn", "SERVICE_ADVISOR", "service.advisor");
        WorkshopPersonnel foreman = new WorkshopPersonnel(FOREMAN_ID, "Quản đốc", "FOREMAN_QC", "foreman.qc");
        when(personnelRepository.findByLoginUsernameAndRoleCodeAndActiveTrue("service.advisor", "SERVICE_ADVISOR"))
                .thenReturn(Optional.of(advisor));
        when(personnelRepository.findByLoginUsernameAndActiveTrue("service.advisor"))
                .thenReturn(Optional.of(advisor));
        when(personnelRepository.findFirstByRoleCodeAndActiveTrueOrderByIdAsc("FOREMAN_QC"))
                .thenReturn(Optional.of(foreman));
        when(jobCardRepository.save(any(JobCard.class))).thenAnswer(inv -> {
            JobCard card = inv.getArgument(0);
            if (card.getId() == null) {
                card.setId(UUID.randomUUID());
            }
            return card;
        });
    }

    private Authentication staffAuth(String role) {
        String username = "FOREMAN_QC".equals(role) ? "foreman.qc" : "service.advisor";
        return new UsernamePasswordAuthenticationToken(
                username, "n/a", List.of(new SimpleGrantedAuthority("ROLE_" + role)));
    }
}
