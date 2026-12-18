package com.mekong.workshop.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.dto.ReceptionCheckInRequest;
import com.mekong.workshop.dto.ReceptionCancelRequest;
import com.mekong.workshop.dto.InspectionSelectionRequest;
import com.mekong.workshop.dto.ReceptionItemApprovalRequest;
import com.mekong.workshop.dto.ReceptionReceiveRequest;
import com.mekong.workshop.dto.ReceptionWalkInRequest;
import com.mekong.workshop.dto.ReceptionPreliminaryDiagnosisRequest;
import com.mekong.workshop.entity.Appointment;
import com.mekong.workshop.entity.AppointmentHistory;
import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.entity.Reception;
import com.mekong.workshop.entity.ReceptionStatusHistory;
import com.mekong.workshop.entity.ServiceRequestItem;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.repository.AppointmentHistoryRepository;
import com.mekong.workshop.repository.AppointmentItemRepository;
import com.mekong.workshop.repository.AppointmentRepository;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.MaintenancePackageRepository;
import com.mekong.workshop.repository.ReceptionIntakePhotoRepository;
import com.mekong.workshop.repository.ReceptionRepository;
import com.mekong.workshop.repository.ReceptionStatusHistoryRepository;
import com.mekong.workshop.repository.ServiceOperationRepository;
import com.mekong.workshop.repository.ServiceRequestItemRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ReceptionServiceTest {
    private static final UUID CUSTOMER_ID =
            UUID.fromString("11111111-1111-4111-8111-111111111201");
    private static final UUID APPOINTMENT_ID = UUID.randomUUID();
    private static final String VIN = "RL4BZ3CDX00000001";

    @Mock private AppointmentRepository appointmentRepository;
    @Mock private AppointmentHistoryRepository appointmentHistoryRepository;
    @Mock private AppointmentItemRepository appointmentItemRepository;
    @Mock private CustomerVehicleRepository customerVehicleRepository;
    @Mock private JobCardRepository jobCardRepository;
    @Mock private ReceptionRepository receptionRepository;
    @Mock private ReceptionStatusHistoryRepository historyRepository;
    @Mock private ServiceRequestItemRepository itemRepository;
    @Mock private ReceptionIntakePhotoRepository photoRepository;
    @Mock private MaintenancePackageRepository packageRepository;
    @Mock private ServiceOperationRepository operationRepository;
    @Mock private ResourceAvailabilityService resourceAvailabilityService;
    @Spy private ObjectMapper objectMapper = new ObjectMapper();

    @InjectMocks
    private ReceptionService service;

    @BeforeEach
    void setUp() {
        service.setJobCardRepository(jobCardRepository);
        lenient().when(resourceAvailabilityService.getServiceBays()).thenReturn(List.of(
                new com.mekong.workshop.dto.ServiceBayAvailabilityDTO((short) 1, "A1", true, "AVAILABLE")));
        lenient().when(receptionRepository.nextReceptionCodeSequence()).thenReturn(123L);
        lenient().when(receptionRepository.saveAndFlush(any(Reception.class))).thenAnswer(invocation -> {
            Reception reception = invocation.getArgument(0);
            if (reception.getId() == null) {
                reception.setId(UUID.randomUUID());
            }
            return reception;
        });
        lenient().when(itemRepository.findByReceptionIdOrderByCreatedAtAscIdAsc(any()))
                .thenReturn(List.of());
        lenient().when(photoRepository.findByReceptionIdOrderByCreatedAtAscIdAsc(any()))
                .thenReturn(List.of());
    }

    @Test
    void checkInTransitionsPendingAppointmentAndCreatesIndependentReception() {
        Appointment appointment = appointment("PENDING_CONFIRMATION");
        appointment.setNote("[CHỈ KIỂM TRA]");
        when(appointmentRepository.findByIdForUpdate(APPOINTMENT_ID)).thenReturn(Optional.of(appointment));
        when(receptionRepository.findFirstByAppointmentIdAndStatusNotOrderByCreatedAtDesc(
                APPOINTMENT_ID, "CANCELLED")).thenReturn(Optional.empty());
        when(customerVehicleRepository.findByVinForUpdate(VIN)).thenReturn(Optional.of(vehicle()));
        when(receptionRepository.existsByVinAndStatusIn(VIN, List.of("CHECKING", "WAITING")))
                .thenReturn(false);
        when(appointmentItemRepository.findByAppointmentIdOrderById(APPOINTMENT_ID)).thenReturn(List.of());

        var result = service.checkIn(
                new ReceptionCheckInRequest(APPOINTMENT_ID, "Khách đến trước giờ xác nhận"),
                staffAuthentication("SERVICE_ADVISOR"));

        assertEquals("ARRIVED", appointment.getStatus());
        assertEquals("CHECKING", result.status());
        assertEquals("APPOINTMENT", result.receptionType());
        assertEquals(APPOINTMENT_ID, result.appointmentId());
        assertEquals(
                "Yêu cầu đặt lịch: [CHỈ KIỂM TRA]\nGhi chú tiếp nhận: Khách đến trước giờ xác nhận",
                result.checkInNote());
        ArgumentCaptor<AppointmentHistory> history = ArgumentCaptor.forClass(AppointmentHistory.class);
        verify(appointmentHistoryRepository).save(history.capture());
        assertEquals("ARRIVED_UNCONFIRMED", history.getValue().getEventType());
        assertEquals("Khách đến trước giờ xác nhận", history.getValue().getReason());
        verify(historyRepository).save(any());
        ArgumentCaptor<ServiceRequestItem> diagnostic = ArgumentCaptor.forClass(ServiceRequestItem.class);
        verify(itemRepository).save(diagnostic.capture());
        assertEquals("DIAGNOSTIC", diagnostic.getValue().getItemType());
        assertEquals("PENDING_APPROVAL", diagnostic.getValue().getApprovalStatus());
    }

    @Test
    void updatesPreliminaryDiagnosisWhileReceptionIsCheckingOrWaiting() {
        UUID receptionId = UUID.randomUUID();
        Reception reception = new Reception();
        reception.setId(receptionId);
        reception.setStatus("CHECKING");
        when(receptionRepository.findByIdForUpdate(receptionId)).thenReturn(Optional.of(reception));

        var response = service.updatePreliminaryDiagnosis(
                receptionId,
                new ReceptionPreliminaryDiagnosisRequest(
                        "Phanh phát tiếng", "Má phanh có dấu hiệu mòn", List.of("Phanh", "ABS")),
                staffAuthentication("SERVICE_ADVISOR"));

        assertEquals("Phanh phát tiếng", response.preliminarySymptoms());
        assertEquals("Má phanh có dấu hiệu mòn", response.preliminaryFindings());
        assertEquals(List.of("Phanh", "ABS"), response.preliminaryChecks());
        assertEquals("advisor.user", reception.getDiagnosedBy());
        assertTrue(reception.getDiagnosedAt() != null);
        verify(receptionRepository).save(reception);
    }

    @Test
    void emptyInspectionSelectionClearsExistingPackageAndSystems() {
        Reception reception = reception("CHECKING");
        reception.setInspectionPackageCode("BASIC");
        reception.setInspectionSystemCodes("[\"ENGINE\"]");
        when(receptionRepository.findByIdForUpdate(reception.getId())).thenReturn(Optional.of(reception));

        var response = service.updateInspectionSelection(
                reception.getId(), new InspectionSelectionRequest(null, List.of()),
                staffAuthentication("SERVICE_ADVISOR"));

        assertEquals(null, reception.getInspectionPackageCode());
        assertEquals("[]", reception.getInspectionSystemCodes());
        assertEquals(null, response.inspectionPackageCode());
        assertEquals(List.of(), response.inspectionSystemCodes());
        verify(receptionRepository).save(reception);
    }

    @Test
    void halfEmptyInspectionSelectionIsRejectedWithSelectionRequiredCode() {
        Reception packageWithoutSystems = reception("CHECKING");
        Reception systemsWithoutPackage = reception("WAITING");
        when(receptionRepository.findByIdForUpdate(packageWithoutSystems.getId()))
                .thenReturn(Optional.of(packageWithoutSystems));
        when(receptionRepository.findByIdForUpdate(systemsWithoutPackage.getId()))
                .thenReturn(Optional.of(systemsWithoutPackage));

        BusinessException packageException = assertThrows(BusinessException.class,
                () -> service.updateInspectionSelection(
                        packageWithoutSystems.getId(),
                        new InspectionSelectionRequest("BASIC", List.of()),
                        staffAuthentication("SERVICE_ADVISOR")));
        BusinessException systemsException = assertThrows(BusinessException.class,
                () -> service.updateInspectionSelection(
                        systemsWithoutPackage.getId(),
                        new InspectionSelectionRequest(null, List.of("ENGINE")),
                        staffAuthentication("SERVICE_ADVISOR")));

        assertEquals("INSPECTION_SELECTION_REQUIRED", packageException.getCode());
        assertEquals(HttpStatus.BAD_REQUEST, packageException.getStatus());
        assertEquals("INSPECTION_SELECTION_REQUIRED", systemsException.getCode());
        assertEquals(HttpStatus.BAD_REQUEST, systemsException.getStatus());
        verify(receptionRepository, never()).save(any(Reception.class));
    }

    @Test
    void duplicateCheckInReturnsOriginalReceptionWithoutCreatingAnother() {
        Reception existing = reception("CHECKING");
        existing.setAppointmentId(APPOINTMENT_ID);
        when(appointmentRepository.findByIdForUpdate(APPOINTMENT_ID))
                .thenReturn(Optional.of(appointment("ARRIVED")));
        when(receptionRepository.findFirstByAppointmentIdAndStatusNotOrderByCreatedAtDesc(
                APPOINTMENT_ID, "CANCELLED")).thenReturn(Optional.of(existing));

        var result = service.checkIn(new ReceptionCheckInRequest(APPOINTMENT_ID, null),
                staffAuthentication("SERVICE_ADVISOR"));

        assertEquals(existing.getId(), result.id());
        verify(receptionRepository, never()).saveAndFlush(any());
        verify(customerVehicleRepository, never()).findByVinForUpdate(any());
    }

    @Test
    void checkInBlocksAnOpenReceptionForTheSameVehicle() {
        when(appointmentRepository.findByIdForUpdate(APPOINTMENT_ID))
                .thenReturn(Optional.of(appointment("CONFIRMED")));
        when(receptionRepository.findFirstByAppointmentIdAndStatusNotOrderByCreatedAtDesc(
                APPOINTMENT_ID, "CANCELLED")).thenReturn(Optional.empty());
        when(customerVehicleRepository.findByVinForUpdate(VIN)).thenReturn(Optional.of(vehicle()));
        Reception openReception = reception("WAITING");
        when(receptionRepository.findByVinAndStatusIn(VIN, List.of("CHECKING", "WAITING")))
                .thenReturn(List.of(openReception));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> service.checkIn(new ReceptionCheckInRequest(APPOINTMENT_ID, null),
                        staffAuthentication("SERVICE_ADVISOR")));

        assertEquals("OPEN_RECEPTION_EXISTS", exception.getCode());
        assertEquals(openReception.getId(), exception.getDetails().get("receptionId"));
        assertEquals(openReception.getReceptionCode(), exception.getDetails().get("receptionNumber"));
        verify(appointmentRepository, never()).save(any());
    }

    @Test
    void pendingAppointmentCannotBeCheckedInWithoutAnAuditNote() {
        when(appointmentRepository.findByIdForUpdate(APPOINTMENT_ID))
                .thenReturn(Optional.of(appointment("PENDING_CONFIRMATION")));
        when(receptionRepository.findFirstByAppointmentIdAndStatusNotOrderByCreatedAtDesc(
                APPOINTMENT_ID, "CANCELLED")).thenReturn(Optional.empty());
        when(customerVehicleRepository.findByVinForUpdate(VIN)).thenReturn(Optional.of(vehicle()));
        when(receptionRepository.existsByVinAndStatusIn(VIN, List.of("CHECKING", "WAITING")))
                .thenReturn(false);

        BusinessException exception = assertThrows(BusinessException.class,
                () -> service.checkIn(new ReceptionCheckInRequest(APPOINTMENT_ID, " "),
                        staffAuthentication("SERVICE_ADVISOR")));

        assertEquals("UNCONFIRMED_ARRIVAL_NOTE_REQUIRED", exception.getCode());
        verify(appointmentRepository, never()).save(any());
    }

    @Test
    void appointmentLookupNormalizesLicensePlateBeforeFindingSchedules() {
        Appointment appointment = appointment("CONFIRMED");
        appointment.setAppointmentCode("APT-20261206-01");
        when(customerVehicleRepository.findByNormalizedLicensePlate("51A12345"))
                .thenReturn(List.of(vehicle()));
        when(appointmentRepository.findByVinInAndStatusIn(
                List.of(VIN), List.of("PENDING_CONFIRMATION", "CONFIRMED", "ARRIVED")))
                .thenReturn(List.of(appointment));
        when(customerVehicleRepository.findByVinIn(List.of(VIN))).thenReturn(List.of(vehicle()));

        var matches = service.lookupAppointments(null, null, "51A-123.45",
                staffAuthentication("SERVICE_ADVISOR"));

        assertEquals(1, matches.size());
        assertEquals(appointment.getAppointmentCode(), matches.get(0).appointmentCode());
        assertEquals(VIN, matches.get(0).vin());
    }

    @Test
    void walkInCreatesCanonicalVehicleAndDoesNotInventAppointment() {
        when(customerVehicleRepository.findByVinForUpdate(VIN)).thenReturn(Optional.empty());
        when(customerVehicleRepository.existsByCustomerId(CUSTOMER_ID)).thenReturn(true);
        when(customerVehicleRepository.findByNormalizedLicensePlate("51A12345")).thenReturn(List.of());
        when(customerVehicleRepository.saveAndFlush(any(CustomerVehicle.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        when(receptionRepository.existsByVinAndStatusIn(VIN, List.of("CHECKING", "WAITING")))
                .thenReturn(false);

        var result = service.createWalkIn(new ReceptionWalkInRequest(
                        CUSTOMER_ID, VIN, "51A-123.45", "Customer", "0908111222",
                        "Toyota", "Corolla Cross", "COROLLA_CROSS", (short) 2024, 12000,
                        List.of(), "Khách không đặt lịch"),
                staffAuthentication("SERVICE_ADVISOR"));

        assertEquals("WALK_IN", result.receptionType());
        assertEquals(null, result.appointmentId());
        assertEquals("CHECKING", result.status());
        ArgumentCaptor<CustomerVehicle> vehicleCaptor = ArgumentCaptor.forClass(CustomerVehicle.class);
        verify(customerVehicleRepository).saveAndFlush(vehicleCaptor.capture());
        assertEquals("COROLLA-CROSS", vehicleCaptor.getValue().getModelCode());
    }

    @Test
    void checkInAfterCancelledReceptionCreatesANewAuditedReception() {
        Appointment appointment = appointment("ARRIVED");
        Reception cancelled = reception("CANCELLED");
        cancelled.setAppointmentId(APPOINTMENT_ID);
        when(appointmentRepository.findByIdForUpdate(APPOINTMENT_ID)).thenReturn(Optional.of(appointment));
        when(receptionRepository.findFirstByAppointmentIdAndStatusOrderByCreatedAtDesc(
                APPOINTMENT_ID, "CANCELLED")).thenReturn(Optional.of(cancelled));
        when(customerVehicleRepository.findByVinForUpdate(VIN)).thenReturn(Optional.of(vehicle()));
        when(receptionRepository.existsByVinAndStatusIn(VIN, List.of("CHECKING", "WAITING")))
                .thenReturn(false);
        when(appointmentItemRepository.findByAppointmentIdOrderById(APPOINTMENT_ID)).thenReturn(List.of());

        var result = service.checkIn(new ReceptionCheckInRequest(APPOINTMENT_ID, "Check-in lại"),
                staffAuthentication("SERVICE_ADVISOR"));

        assertEquals("CHECKING", result.status());
        assertTrue(!cancelled.getId().equals(result.id()));
        ArgumentCaptor<ReceptionStatusHistory> history =
                ArgumentCaptor.forClass(ReceptionStatusHistory.class);
        verify(historyRepository).save(history.capture());
        assertEquals("REOPENED", history.getValue().getEventType());
        assertTrue(history.getValue().getReason().contains(cancelled.getReceptionCode()));
    }

    @Test
    void staffReceptionListReturnsPagedItemsWithBatchedCounts() {
        Reception reception = reception("CHECKING");
        when(receptionRepository.findAll(
                org.mockito.ArgumentMatchers.<Specification<Reception>>any(),
                org.mockito.ArgumentMatchers.<Pageable>any()))
                .thenReturn(new PageImpl<>(List.of(reception), PageRequest.of(0, 20), 1));
        when(customerVehicleRepository.findByVinIn(List.of(VIN))).thenReturn(List.of(vehicle()));
        when(itemRepository.countItemsByReceptionIds(List.of(reception.getId())))
                .thenReturn(java.util.Collections.singletonList(new Object[]{reception.getId(), 2L}));

        var result = service.list("CHECKING,WAITING", LocalDate.now(), VIN, 1, 20,
                staffAuthentication("SERVICE_ADVISOR"));

        assertEquals(1, result.totalElements());
        assertEquals(1, result.meta().total());
        assertEquals(reception.getReceptionCode(), result.data().get(0).receptionNumber());
        assertEquals(2L, result.data().get(0).itemCount());
        assertEquals("51A12345", result.data().get(0).licensePlate());
    }

    @Test
    void staffReceptionListAcceptsZeroBasedFirstPage() {
        when(receptionRepository.findAll(
                org.mockito.ArgumentMatchers.<Specification<Reception>>any(),
                org.mockito.ArgumentMatchers.<Pageable>any()))
                .thenReturn(new PageImpl<>(List.of(), PageRequest.of(0, 10), 0));

        service.list(null, null, null, 0, 10, staffAuthentication("SERVICE_ADVISOR"));

        verify(receptionRepository).findAll(
                org.mockito.ArgumentMatchers.<Specification<Reception>>any(),
                eq(PageRequest.of(0, 10, Sort.by(Sort.Direction.DESC, "createdAt"))));
    }

    @Test
    void onlyReceptionOwnerCanApproveAnItemAndAcceptanceAuthorizesRepair() {
        Reception reception = reception("RECEIVED");
        ServiceRequestItem item = new ServiceRequestItem();
        item.setId(UUID.randomUUID());
        item.setReceptionId(reception.getId());
        item.setApprovalStatus("PENDING_APPROVAL");
        item.setRepairAuthorized(false);
        when(receptionRepository.findByIdForUpdate(reception.getId())).thenReturn(Optional.of(reception));
        when(itemRepository.findByIdAndReceptionIdForUpdate(item.getId(), reception.getId()))
                .thenReturn(Optional.of(item));
        when(itemRepository.findByReceptionIdOrderByCreatedAtAscIdAsc(reception.getId()))
                .thenReturn(List.of(item));

        var result = service.approveItem(reception.getId(), item.getId(),
                new ReceptionItemApprovalRequest("ACCEPTED", null), customerAuthentication(CUSTOMER_ID));

        assertEquals("ACCEPTED", result.items().get(0).approvalStatus());
        assertTrue(result.items().get(0).repairAuthorized());
        assertEquals("customer.user", item.getApprovedBy());
        verify(itemRepository).save(item);
    }

    @Test
    void anotherCustomerCannotApproveVehicleWork() {
        Reception reception = reception("CHECKING");
        when(receptionRepository.findByIdForUpdate(reception.getId())).thenReturn(Optional.of(reception));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> service.approveItem(reception.getId(), UUID.randomUUID(),
                        new ReceptionItemApprovalRequest("ACCEPTED", null),
                        customerAuthentication(UUID.randomUUID())));

        assertEquals(HttpStatus.FORBIDDEN, exception.getStatus());
        verify(itemRepository, never()).findByIdAndReceptionIdForUpdate(any(), any());
    }

    @Test
    void receptionCannotBeFinalizedWithoutCustomerAcknowledgement() {
        Reception reception = reception("CHECKING");
        when(receptionRepository.findByIdForUpdate(reception.getId())).thenReturn(Optional.of(reception));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> service.receive(reception.getId(), receiveRequest(false),
                        staffAuthentication("SERVICE_ADVISOR")));

        assertEquals("CUSTOMER_ACKNOWLEDGEMENT_REQUIRED", exception.getCode());
        verify(receptionRepository, never()).saveAndFlush(any());
    }

    @Test
    void receptionCannotBeFinalizedWithoutAnActiveServiceItem() {
        Reception reception = reception("CHECKING");
        when(receptionRepository.findByIdForUpdate(reception.getId())).thenReturn(Optional.of(reception));
        when(itemRepository.findByReceptionIdOrderByCreatedAtAscIdAsc(reception.getId()))
                .thenReturn(List.of());

        BusinessException exception = assertThrows(BusinessException.class,
                () -> service.receive(reception.getId(), receiveRequest(true),
                        staffAuthentication("SERVICE_ADVISOR")));

        assertEquals(HttpStatus.UNPROCESSABLE_ENTITY, exception.getStatus());
        assertEquals("RECEPTION_ITEM_REQUIRED", exception.getCode());
        verify(receptionRepository, never()).saveAndFlush(any());
    }

    @Test
    void receivedRecordsTheHandoverAndFreezesReceptionStatus() {
        Reception reception = reception("CHECKING");
        when(receptionRepository.findByIdForUpdate(reception.getId())).thenReturn(Optional.of(reception));
        ServiceRequestItem item = new ServiceRequestItem();
        item.setApprovalStatus("PENDING_APPROVAL");
        when(itemRepository.findByReceptionIdOrderByCreatedAtAscIdAsc(reception.getId()))
                .thenReturn(List.of(item));

        var result = service.receive(reception.getId(), receiveRequest(true),
                staffAuthentication("SERVICE_ADVISOR"));

        assertEquals("RECEIVED", result.status());
        assertTrue(result.customerAcknowledged());
        assertEquals("Nguyễn Văn A", result.handedOverBy());
        assertEquals("HALF", result.fuelLevel());
        assertEquals(12000, result.odometerAtReception());
        assertFalse(result.exteriorChecklist().isEmpty());
        ArgumentCaptor<ReceptionStatusHistory> historyCaptor =
                ArgumentCaptor.forClass(ReceptionStatusHistory.class);
        verify(historyRepository).save(historyCaptor.capture());
        assertEquals("Khách đã ký xác nhận bàn giao", historyCaptor.getValue().getReason());
    }

    @Test
    void checkingReceptionCanReturnToWaitingAndWritesHistory() {
        Reception reception = reception("CHECKING");
        when(receptionRepository.findByIdForUpdate(reception.getId())).thenReturn(Optional.of(reception));
        when(receptionRepository.saveAndFlush(reception)).thenReturn(reception);

        var result = service.returnToWaiting(reception.getId(), staffAuthentication("SERVICE_ADVISOR"));

        assertEquals("WAITING", result.status());
        verify(historyRepository).save(org.mockito.ArgumentMatchers.argThat(history ->
                "RETURNED_TO_WAITING".equals(history.getEventType())
                        && "CHECKING".equals(history.getPreviousStatus())
                        && "WAITING".equals(history.getNewStatus())));
    }

    @Test
    void onlyCheckingReceptionCanReturnToWaiting() {
        Reception reception = reception("RECEIVED");
        when(receptionRepository.findByIdForUpdate(reception.getId())).thenReturn(Optional.of(reception));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> service.returnToWaiting(reception.getId(), staffAuthentication("SERVICE_ADVISOR")));

        assertEquals("RECEPTION_NOT_CHECKING", exception.getCode());
        verify(receptionRepository, never()).saveAndFlush(any());
    }

    @Test
    void cancellingReceptionRevokesAnyPreviouslyAcceptedRepairAuthorization() {
        Reception reception = reception("CHECKING");
        ServiceRequestItem item = new ServiceRequestItem();
        item.setId(UUID.randomUUID());
        item.setReceptionId(reception.getId());
        item.setApprovalStatus("ACCEPTED");
        item.setRepairAuthorized(true);
        when(receptionRepository.findByIdForUpdate(reception.getId())).thenReturn(Optional.of(reception));
        when(itemRepository.findByReceptionIdOrderByCreatedAtAscIdAsc(reception.getId()))
                .thenReturn(List.of(item));
        when(itemRepository.findByReceptionIdOrderByCreatedAtAscIdAsc(reception.getId()))
                .thenReturn(List.of(item));

        var result = service.cancel(reception.getId(), new ReceptionCancelRequest("Khách không ký nhận"),
                staffAuthentication("SERVICE_ADVISOR"));

        assertEquals("CANCELLED", result.status());
        assertEquals("CANCELLED", item.getApprovalStatus());
        assertFalse(item.isRepairAuthorized());
        assertEquals("Khách không ký nhận", result.cancellationReason());
        verify(itemRepository).save(item);
        verify(historyRepository).save(any());
    }

    private Appointment appointment(String status) {
        Appointment appointment = new Appointment();
        appointment.setId(APPOINTMENT_ID);
        appointment.setVin(VIN);
        appointment.setCustomerId(CUSTOMER_ID);
        appointment.setAppointmentDate(LocalDateTime.now().plusHours(1));
        appointment.setStatus(status);
        return appointment;
    }

    private CustomerVehicle vehicle() {
        CustomerVehicle vehicle = new CustomerVehicle();
        vehicle.setVin(VIN);
        vehicle.setCustomerId(CUSTOMER_ID);
        vehicle.setLicensePlate("51A12345");
        vehicle.setModelCode("COROLLA-CROSS");
        return vehicle;
    }

    private Reception reception(String status) {
        Reception reception = new Reception();
        reception.setId(UUID.randomUUID());
        reception.setReceptionCode("REC-20261206-00000123");
        reception.setReceptionType("WALK_IN");
        reception.setVin(VIN);
        reception.setCustomerId(CUSTOMER_ID);
        reception.setStatus(status);
        reception.setExteriorChecklist("[]");
        reception.setCreatedBy("advisor.user");
        reception.setCreatedAt(LocalDateTime.now());
        reception.setUpdatedAt(LocalDateTime.now());
        return reception;
    }

    private ReceptionReceiveRequest receiveRequest(boolean acknowledged) {
        return new ReceptionReceiveRequest("Nguyễn Văn A", 12000, "HALF",
                List.of("Cản trước", "Cửa trái"), "Không có tài sản", null,
                false, null, acknowledged);
    }

    private Authentication staffAuthentication(String role) {
        return new UsernamePasswordAuthenticationToken("advisor.user", "n/a",
                List.of(new SimpleGrantedAuthority("ROLE_" + role)));
    }

    private Authentication customerAuthentication(UUID customerId) {
        return new UsernamePasswordAuthenticationToken("customer.user", "n/a", List.of(
                new SimpleGrantedAuthority("ROLE_CUSTOMER"),
                new SimpleGrantedAuthority("CUSTOMER_ID_" + customerId)));
    }
}
