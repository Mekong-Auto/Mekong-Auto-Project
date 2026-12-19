package com.mekong.workshop.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.dto.InvoiceDTO;
import com.mekong.workshop.entity.Appointment;
import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.JobTask;
import com.mekong.workshop.entity.MaintenancePackage;
import com.mekong.workshop.entity.MaintenancePackageModelPrice;
import com.mekong.workshop.entity.QcInspection;
import com.mekong.workshop.entity.ServiceRequestItem;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.repository.AppointmentRepository;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.JobCardStatusHistoryRepository;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.MaintenancePackageModelPriceRepository;
import com.mekong.workshop.repository.MaintenancePackageOperationRepository;
import com.mekong.workshop.repository.MaintenancePackageRepository;
import com.mekong.workshop.repository.QcInspectionRepository;
import com.mekong.workshop.repository.RecallCampaignRepository;
import com.mekong.workshop.repository.RecallCampaignVinRepository;
import com.mekong.workshop.repository.ServiceOperationRepository;
import com.mekong.workshop.repository.ServiceQuotationRepository;
import com.mekong.workshop.repository.ServiceRequestItemRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class P1PackageAndInspectionInvoiceTest {

    private static final String VIN = "RL4BZ3CDX00000001";

    private JobCardRepository jobCardRepository;
    private AppointmentRepository appointmentRepository;
    private CustomerVehicleRepository vehicleRepository;
    private QcInspectionRepository qcInspectionRepository;
    private ServiceQuotationRepository quotationRepository;
    private JobCardStatusHistoryRepository statusHistoryRepository;
    private JobTaskRepository jobTaskRepository;
    private PartsClient partsClient;
    private ServiceRequestItemRepository serviceRequestItemRepository;
    private MaintenancePackageRepository maintenancePackageRepository;
    private MaintenancePackageModelPriceRepository modelPriceRepository;
    private FinancePaymentVerifier financePaymentVerifier;

    private JobCardService jobCardService;

    @BeforeEach
    void setUp() {
        jobCardRepository = mock(JobCardRepository.class);
        appointmentRepository = mock(AppointmentRepository.class);
        vehicleRepository = mock(CustomerVehicleRepository.class);
        qcInspectionRepository = mock(QcInspectionRepository.class);
        quotationRepository = mock(ServiceQuotationRepository.class);
        statusHistoryRepository = mock(JobCardStatusHistoryRepository.class);
        jobTaskRepository = mock(JobTaskRepository.class);
        partsClient = mock(PartsClient.class);
        serviceRequestItemRepository = mock(ServiceRequestItemRepository.class);
        maintenancePackageRepository = mock(MaintenancePackageRepository.class);
        modelPriceRepository = mock(MaintenancePackageModelPriceRepository.class);
        financePaymentVerifier = mock(FinancePaymentVerifier.class);

        jobCardService = new JobCardService(
                jobCardRepository, appointmentRepository, vehicleRepository,
                qcInspectionRepository, quotationRepository, statusHistoryRepository,
                partsClient, new ObjectMapper(), null);
        jobCardService.setRecallDependencies(
                mock(RecallCampaignRepository.class), mock(RecallCampaignVinRepository.class), jobTaskRepository);
        jobCardService.setServiceRequestItemRepository(serviceRequestItemRepository);
        jobCardService.setServiceCatalogDependencies(
                maintenancePackageRepository,
                mock(MaintenancePackageOperationRepository.class),
                mock(ServiceOperationRepository.class),
                mock(InspectionCatalogService.class));
        jobCardService.setMaintenancePackageModelPriceRepository(modelPriceRepository);
        jobCardService.setFinancePaymentVerifier(financePaymentVerifier);
    }

    @Test
    void packageInvoiceIncludesModelSpecificPartsCostAndVatFromReceptionPackage() {
        UUID jobCardId = UUID.randomUUID();
        UUID receptionId = UUID.randomUUID();
        UUID packageId = UUID.randomUUID();

        JobCard card = new JobCard();
        card.setId(jobCardId);
        card.setJobCardNumber("JC-PKG-001");
        card.setVin(VIN);
        card.setCustomerId(UUID.randomUUID());
        card.setReceptionId(receptionId);
        card.setServiceType("PERIODIC_MAINTENANCE");
        card.setBillingMode("CUSTOMER_PAY");
        card.setStatus("QC_PASSED");

        JobTask task = new JobTask();
        task.setId(UUID.randomUUID());
        task.setJobCardId(jobCardId);
        task.setTaskType("MAINTENANCE");
        task.setBillingParty("CUSTOMER");
        task.setApprovalOrigin("IN_PACKAGE");
        task.setApprovalStatus("NOT_REQUIRED");
        task.setStatus("FINISHED");
        task.setStandardLaborHours(new BigDecimal("1.90"));
        task.setHourlyRate(new BigDecimal("350000.00")); // 665,000.00 labor

        ServiceRequestItem pkgItem = new ServiceRequestItem();
        pkgItem.setItemType("MAINTENANCE_PACKAGE");
        pkgItem.setItemCode("MAINT-10000");
        pkgItem.setApprovalStatus("ACCEPTED");

        MaintenancePackage pkg = new MaintenancePackage();
        pkg.setId(packageId);
        pkg.setCode("MAINT-10000");
        pkg.setEstimatedCost(new BigDecimal("1215000.00"));

        CustomerVehicle vehicle = new CustomerVehicle();
        vehicle.setVin(VIN);
        vehicle.setModel("Vios");
        vehicle.setModelCode("VIOS");

        MaintenancePackageModelPrice modelPrice = new MaintenancePackageModelPrice();
        modelPrice.setMaintenancePackageId(packageId);
        modelPrice.setModelCode("VIOS");
        modelPrice.setLaborCost(new BigDecimal("665000.00"));
        modelPrice.setPartsCost(new BigDecimal("550000.00"));
        modelPrice.setEstimatedCost(new BigDecimal("1215000.00"));

        QcInspection qc = new QcInspection();
        qc.setResult("PASSED");

        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(jobCardRepository.findById(jobCardId)).thenReturn(Optional.of(card));
        when(jobCardRepository.save(card)).thenReturn(card);
        when(quotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of());
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(task));
        when(qcInspectionRepository.findByJobCardIdOrderByInspectedAtDescIdDesc(jobCardId))
                .thenReturn(List.of(qc));
        when(serviceRequestItemRepository.findByReceptionIdOrderByCreatedAtAscIdAsc(receptionId))
                .thenReturn(List.of(pkgItem));
        when(maintenancePackageRepository.findByCodeIgnoreCaseAndActiveTrue("MAINT-10000"))
                .thenReturn(Optional.of(pkg));
        when(vehicleRepository.findById(VIN)).thenReturn(Optional.of(vehicle));
        when(modelPriceRepository.findByMaintenancePackageIdInAndModelCodeIgnoreCase(List.of(packageId), "VIOS"))
                .thenReturn(List.of(modelPrice));

        InvoiceDTO invoice = jobCardService.checkout(jobCardId, "service.advisor");

        assertEquals(new BigDecimal("1215000.00"), invoice.subtotal());
        assertEquals(new BigDecimal("121500.00"), invoice.taxAmount());
        assertEquals(new BigDecimal("1336500.00"), invoice.totalAmount());
        assertEquals("PAYMENT_PENDING", card.getStatus());
    }

    @Test
    void packageInvoiceResolvesPartsCostFromAppointmentMilestone() {
        UUID jobCardId = UUID.randomUUID();
        UUID appointmentId = UUID.randomUUID();
        UUID packageId = UUID.randomUUID();

        JobCard card = new JobCard();
        card.setId(jobCardId);
        card.setJobCardNumber("JC-PKG-002");
        card.setVin(VIN);
        card.setCustomerId(UUID.randomUUID());
        card.setAppointmentId(appointmentId);
        card.setServiceType("PERIODIC_MAINTENANCE");
        card.setBillingMode("CUSTOMER_PAY");
        card.setStatus("PAYMENT_PENDING");

        JobTask task = new JobTask();
        task.setId(UUID.randomUUID());
        task.setJobCardId(jobCardId);
        task.setTaskType("MAINTENANCE");
        task.setBillingParty("CUSTOMER");
        task.setApprovalOrigin("IN_PACKAGE");
        task.setApprovalStatus("NOT_REQUIRED");
        task.setStatus("FINISHED");
        task.setStandardLaborHours(new BigDecimal("1.00"));
        task.setHourlyRate(new BigDecimal("350000.00"));

        Appointment appointment = new Appointment();
        appointment.setId(appointmentId);
        appointment.setMileageMilestone(5000);

        MaintenancePackage pkg = new MaintenancePackage();
        pkg.setId(packageId);
        pkg.setCode("MAINT-5000");

        CustomerVehicle vehicle = new CustomerVehicle();
        vehicle.setVin(VIN);
        vehicle.setModel("Camry");
        vehicle.setModelCode("CAMRY");

        MaintenancePackageModelPrice modelPrice = new MaintenancePackageModelPrice();
        modelPrice.setMaintenancePackageId(packageId);
        modelPrice.setModelCode("CAMRY");
        modelPrice.setPartsCost(new BigDecimal("440000.00"));

        when(jobCardRepository.findById(jobCardId)).thenReturn(Optional.of(card));
        when(quotationRepository.findByJobCardId(jobCardId)).thenReturn(List.of());
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(task));
        when(appointmentRepository.findById(appointmentId)).thenReturn(Optional.of(appointment));
        when(maintenancePackageRepository.findByActiveTrueAndMileageMilestone(5000))
                .thenReturn(List.of(pkg));
        when(vehicleRepository.findById(VIN)).thenReturn(Optional.of(vehicle));
        when(modelPriceRepository.findByMaintenancePackageIdInAndModelCodeIgnoreCase(List.of(packageId), "CAMRY"))
                .thenReturn(List.of(modelPrice));

        InvoiceDTO invoice = jobCardService.getInvoice(jobCardId);

        assertEquals(new BigDecimal("790000.00"), invoice.subtotal());
        assertEquals(new BigDecimal("79000.00"), invoice.taxAmount());
        assertEquals(new BigDecimal("869000.00"), invoice.totalAmount());
    }

    @Test
    void inspectionOnlyCheckoutBlocksCompletionWhenFinancePaymentNotConfirmed() {
        UUID jobCardId = UUID.randomUUID();
        JobCard card = new JobCard();
        card.setId(jobCardId);
        card.setJobCardNumber("JC-INSP-001");
        card.setVin(VIN);
        card.setCustomerId(UUID.randomUUID());
        card.setStatus("INSPECTING");
        card.setResolution("INSPECTION_ONLY");
        card.setInspectionFeePayable(new BigDecimal("350000.00"));

        JobTask diagnosis = new JobTask();
        diagnosis.setTaskType("DIAGNOSIS");
        diagnosis.setStatus("FINISHED");
        diagnosis.setNotes("Hoàn tất kiểm tra");

        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(diagnosis));
        doThrow(new BusinessException(HttpStatus.CONFLICT, "PAYMENT_NOT_CONFIRMED", "Chưa thanh toán"))
                .when(financePaymentVerifier)
                .requirePaid("SRV-JC-INSP-001", jobCardId, new BigDecimal("385000.00"));

        BusinessException ex = assertThrows(BusinessException.class,
                () -> jobCardService.checkout(jobCardId, "service.advisor"));

        assertEquals(HttpStatus.CONFLICT, ex.getStatus());
        assertEquals("PAYMENT_NOT_CONFIRMED", ex.getCode());
        assertEquals("INSPECTING", card.getStatus());
        assertNull(card.getInspectionFeeCollectedAt());
        verify(jobCardRepository, never()).save(any());
    }

    @Test
    void inspectionOnlyZeroFeeSkipsFinanceVerifier() {
        UUID jobCardId = UUID.randomUUID();
        JobCard card = new JobCard();
        card.setId(jobCardId);
        card.setJobCardNumber("JC-INSP-FREE");
        card.setVin(VIN);
        card.setCustomerId(UUID.randomUUID());
        card.setStatus("INSPECTING");
        card.setResolution("INSPECTION_ONLY");
        card.setInspectionFeePayable(BigDecimal.ZERO);

        JobTask diagnosis = new JobTask();
        diagnosis.setTaskType("DIAGNOSIS");
        diagnosis.setStatus("FINISHED");
        diagnosis.setNotes("Miễn phí kiểm tra");

        when(jobCardRepository.findByIdForUpdate(jobCardId)).thenReturn(Optional.of(card));
        when(jobTaskRepository.findByJobCardId(jobCardId)).thenReturn(List.of(diagnosis));
        when(jobCardRepository.save(card)).thenReturn(card);

        InvoiceDTO invoice = jobCardService.checkout(jobCardId, "service.advisor");

        assertEquals("INSPECTION_COMPLETED", card.getStatus());
        assertEquals(new BigDecimal("0.00"), invoice.totalAmount());
        verifyNoInteractions(financePaymentVerifier);
    }
}
