package com.mekong.workshop.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.dto.ReceptionCheckInRequest;
import com.mekong.workshop.dto.ReceptionCancelRequest;
import com.mekong.workshop.dto.ReceptionItemApprovalRequest;
import com.mekong.workshop.dto.ReceptionReceiveRequest;
import com.mekong.workshop.dto.ReceptionWalkInRequest;
import com.mekong.workshop.entity.Appointment;
import com.mekong.workshop.entity.AppointmentHistory;
import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.entity.Reception;
import com.mekong.workshop.entity.ServiceRequestItem;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.repository.AppointmentHistoryRepository;
import com.mekong.workshop.repository.AppointmentItemRepository;
import com.mekong.workshop.repository.AppointmentRepository;
import com.mekong.workshop.repository.CustomerVehicleRepository;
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

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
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
        when(receptionRepository.findByAppointmentId(APPOINTMENT_ID)).thenReturn(Optional.empty());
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
    }

    @Test
    void duplicateCheckInReturnsOriginalReceptionWithoutCreatingAnother() {
        Reception existing = reception("CHECKING");
        existing.setAppointmentId(APPOINTMENT_ID);
        when(appointmentRepository.findByIdForUpdate(APPOINTMENT_ID))
                .thenReturn(Optional.of(appointment("ARRIVED")));
        when(receptionRepository.findByAppointmentId(APPOINTMENT_ID)).thenReturn(Optional.of(existing));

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
        when(receptionRepository.findByAppointmentId(APPOINTMENT_ID)).thenReturn(Optional.empty());
        when(customerVehicleRepository.findByVinForUpdate(VIN)).thenReturn(Optional.of(vehicle()));
        when(receptionRepository.existsByVinAndStatusIn(VIN, List.of("CHECKING", "WAITING")))
                .thenReturn(true);

        BusinessException exception = assertThrows(BusinessException.class,
                () -> service.checkIn(new ReceptionCheckInRequest(APPOINTMENT_ID, null),
                        staffAuthentication("SERVICE_ADVISOR")));

        assertEquals("OPEN_RECEPTION_EXISTS", exception.getCode());
        verify(appointmentRepository, never()).save(any());
    }

    @Test
    void pendingAppointmentCannotBeCheckedInWithoutAnAuditNote() {
        when(appointmentRepository.findByIdForUpdate(APPOINTMENT_ID))
                .thenReturn(Optional.of(appointment("PENDING_CONFIRMATION")));
        when(receptionRepository.findByAppointmentId(APPOINTMENT_ID)).thenReturn(Optional.empty());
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
                        "Toyota", "Corolla Cross", "COROLLA-CROSS", (short) 2024, 12000,
                        List.of(), "Khách không đặt lịch"),
                staffAuthentication("SERVICE_ADVISOR"));

        assertEquals("WALK_IN", result.receptionType());
        assertEquals(null, result.appointmentId());
        assertEquals("CHECKING", result.status());
        verify(customerVehicleRepository).saveAndFlush(any(CustomerVehicle.class));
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
    void receivedRecordsTheHandoverAndFreezesReceptionStatus() {
        Reception reception = reception("CHECKING");
        when(receptionRepository.findByIdForUpdate(reception.getId())).thenReturn(Optional.of(reception));

        var result = service.receive(reception.getId(), receiveRequest(true),
                staffAuthentication("SERVICE_ADVISOR"));

        assertEquals("RECEIVED", result.status());
        assertTrue(result.customerAcknowledged());
        assertEquals("Nguyễn Văn A", result.handedOverBy());
        assertEquals("HALF", result.fuelLevel());
        assertEquals(12000, result.odometerAtReception());
        assertFalse(result.exteriorChecklist().isEmpty());
        verify(historyRepository).save(any());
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
