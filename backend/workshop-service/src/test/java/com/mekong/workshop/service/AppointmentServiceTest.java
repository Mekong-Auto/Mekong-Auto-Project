package com.mekong.workshop.service;

import com.mekong.workshop.entity.Appointment;
import com.mekong.workshop.entity.CustomerVehicle;
import com.mekong.workshop.entity.ServiceBay;
import com.mekong.workshop.repository.AppointmentRepository;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.repository.ServiceBayRepository;
import com.mekong.workshop.exception.BusinessException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AppointmentServiceTest {

    @Mock
    private AppointmentRepository appointmentRepository;

    @Mock
    private CustomerVehicleRepository customerVehicleRepository;

    @Mock
    private ServiceBayRepository serviceBayRepository;

    @InjectMocks
    private AppointmentService appointmentService;

    private final UUID customerId = UUID.randomUUID();
    private final String vin = "RL4BZ3CDX00000001";

    @Test
    void createAppointmentRejectsInvalidVinAsBadRequest() {
        Appointment appointment = new Appointment();
        appointment.setCustomerId(customerId);
        appointment.setAppointmentDate(futureSlot());
        appointment.setServiceType("GENERAL_REPAIR");
        appointment.setVin("I2345678901234567");

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class, () -> appointmentService.createAppointment(appointment));

        assertEquals(HttpStatus.BAD_REQUEST, exception.getStatusCode());
        verifyNoInteractions(customerVehicleRepository);
        verify(appointmentRepository, never()).save(appointment);
    }

    @Test
    void customerCreateUsesAuthenticatedCustomerAndRequiresVehicleOwnership() {
        UUID forgedCustomerId = UUID.randomUUID();
        Appointment appointment = new Appointment();
        appointment.setId(UUID.randomUUID());
        appointment.setCustomerId(forgedCustomerId);
        appointment.setVin(vin);
        appointment.setAppointmentDate(futureSlot());
        appointment.setServiceType("GENERAL_REPAIR");
        appointment.setStatus("ARRIVED");
        appointment.setServiceAdvisorId(UUID.randomUUID());
        CustomerVehicle vehicle = new CustomerVehicle();
        vehicle.setVin(vin);
        vehicle.setCustomerId(customerId);
        when(customerVehicleRepository.findById(vin)).thenReturn(Optional.of(vehicle));
        when(serviceBayRepository.lockActiveBays()).thenReturn(List.of(mock(ServiceBay.class)));
        when(appointmentRepository.countByAppointmentDateGreaterThanEqualAndAppointmentDateLessThanAndStatusIn(
                any(LocalDateTime.class), any(LocalDateTime.class), anyList())).thenReturn(0L);
        when(appointmentRepository.save(appointment)).thenReturn(appointment);

        Appointment created = appointmentService.createAppointment(appointment, customerId);

        assertEquals(customerId, created.getCustomerId());
        assertEquals("BOOKED", created.getStatus());
        assertNull(created.getServiceAdvisorId());
        assertNull(created.getId());
        verify(appointmentRepository).save(appointment);
    }

    @Test
    void customerCannotBookVehicleOwnedByAnotherCustomer() {
        Appointment appointment = new Appointment();
        appointment.setVin(vin);
        appointment.setAppointmentDate(futureSlot());
        appointment.setServiceType("GENERAL_REPAIR");
        CustomerVehicle vehicle = new CustomerVehicle();
        vehicle.setVin(vin);
        vehicle.setCustomerId(UUID.randomUUID());
        when(customerVehicleRepository.findById(vin)).thenReturn(Optional.of(vehicle));

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> appointmentService.createAppointment(appointment, customerId));

        assertEquals(HttpStatus.NOT_FOUND, exception.getStatusCode());
        verify(appointmentRepository, never()).save(any());
    }

    @Test
    void customerCanCancelTheirBookedAppointment() {
        UUID appointmentId = UUID.randomUUID();
        Appointment appointment = new Appointment();
        appointment.setId(appointmentId);
        appointment.setCustomerId(customerId);
        appointment.setStatus("BOOKED");
        when(appointmentRepository.findByIdForUpdate(appointmentId)).thenReturn(Optional.of(appointment));
        when(appointmentRepository.save(appointment)).thenReturn(appointment);

        Appointment cancelled = appointmentService.cancel(appointmentId, customerId);

        assertEquals("CANCELLED", cancelled.getStatus());
        verify(appointmentRepository).save(appointment);
    }

    @Test
    void customerCannotCancelAnotherCustomersAppointment() {
        UUID appointmentId = UUID.randomUUID();
        Appointment appointment = new Appointment();
        appointment.setId(appointmentId);
        appointment.setCustomerId(UUID.randomUUID());
        appointment.setStatus("BOOKED");
        when(appointmentRepository.findByIdForUpdate(appointmentId)).thenReturn(Optional.of(appointment));

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> appointmentService.cancel(appointmentId, customerId));

        assertEquals(HttpStatus.NOT_FOUND, exception.getStatusCode());
        verify(appointmentRepository, never()).save(any());
    }

    @Test
    void customerCannotCancelAppointmentThatIsNotBooked() {
        UUID appointmentId = UUID.randomUUID();
        Appointment appointment = new Appointment();
        appointment.setId(appointmentId);
        appointment.setCustomerId(customerId);
        appointment.setStatus("RESCHEDULED");
        when(appointmentRepository.findByIdForUpdate(appointmentId)).thenReturn(Optional.of(appointment));

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> appointmentService.cancel(appointmentId, customerId));

        assertEquals(HttpStatus.CONFLICT, exception.getStatusCode());
        verify(appointmentRepository, never()).save(any());
    }

    @Test
    void customerBookingReturnsSlotFullAtBayCapacity() {
        Appointment appointment = new Appointment();
        appointment.setVin(vin);
        appointment.setAppointmentDate(futureSlot().withMinute(30));
        appointment.setServiceType("GENERAL_REPAIR");
        CustomerVehicle vehicle = new CustomerVehicle();
        vehicle.setVin(vin);
        vehicle.setCustomerId(customerId);
        when(customerVehicleRepository.findById(vin)).thenReturn(Optional.of(vehicle));
        when(serviceBayRepository.lockActiveBays()).thenReturn(List.of(mock(ServiceBay.class), mock(ServiceBay.class)));
        when(appointmentRepository.countByAppointmentDateGreaterThanEqualAndAppointmentDateLessThanAndStatusIn(
                any(LocalDateTime.class), any(LocalDateTime.class), anyList())).thenReturn(2L);

        BusinessException exception = assertThrows(BusinessException.class,
                () -> appointmentService.createAppointment(appointment, customerId));

        assertEquals("SLOT_FULL", exception.getCode());
        verify(appointmentRepository, never()).save(any());
    }

    @Test
    void customerBookingReturnsWorkshopNotReadyWhenNoActiveBays() {
        Appointment appointment = new Appointment();
        appointment.setVin(vin);
        appointment.setAppointmentDate(futureSlot().withMinute(30));
        appointment.setServiceType("GENERAL_REPAIR");
        CustomerVehicle vehicle = new CustomerVehicle();
        vehicle.setVin(vin);
        vehicle.setCustomerId(customerId);
        when(customerVehicleRepository.findById(vin)).thenReturn(Optional.of(vehicle));
        when(serviceBayRepository.lockActiveBays()).thenReturn(List.of());

        BusinessException exception = assertThrows(BusinessException.class,
                () -> appointmentService.createAppointment(appointment, customerId));

        assertEquals("WORKSHOP_NOT_READY", exception.getCode());
        verify(appointmentRepository, never()).save(any());
    }

    @Test
    void createRejectsMinutesOutsideHalfHourSlotsWithCode() {
        Appointment appointment = new Appointment();
        appointment.setCustomerId(customerId);
        appointment.setAppointmentDate(futureSlot().withMinute(15));
        appointment.setServiceType("GENERAL_REPAIR");
        appointment.setVin(vin);

        BusinessException exception = assertThrows(BusinessException.class,
                () -> appointmentService.createAppointment(appointment));

        assertEquals("INVALID_SLOT", exception.getCode());
        verifyNoInteractions(appointmentRepository);
    }

    @Test
    void rescheduleValidatesCapacityAndKeepsAppointmentCode() {
        UUID id = UUID.randomUUID();
        LocalDateTime newDate = futureSlot().plusDays(2).withMinute(30);
        Appointment appointment = new Appointment();
        appointment.setId(id);
        appointment.setStatus("BOOKED");
        appointment.setAppointmentCode("APT-KEEP-001");
        when(appointmentRepository.findByIdForUpdate(id)).thenReturn(Optional.of(appointment));
        when(serviceBayRepository.lockActiveBays()).thenReturn(List.of(mock(ServiceBay.class)));
        when(appointmentRepository
                .countByAppointmentDateGreaterThanEqualAndAppointmentDateLessThanAndIdNotAndStatusIn(
                        any(LocalDateTime.class), any(LocalDateTime.class), eq(id), anyList()))
                .thenReturn(0L);
        when(appointmentRepository.save(appointment)).thenReturn(appointment);

        Appointment updated = appointmentService.reschedule(id, newDate);

        assertEquals(newDate, updated.getAppointmentDate());
        assertEquals("RESCHEDULED", updated.getStatus());
        assertEquals("APT-KEEP-001", updated.getAppointmentCode());
    }

    @Test
    void rescheduleRejectsFullSlotAndInvalidMinute() {
        UUID id = UUID.randomUUID();
        Appointment appointment = new Appointment();
        appointment.setId(id);
        appointment.setStatus("RESCHEDULED");
        when(appointmentRepository.findByIdForUpdate(id)).thenReturn(Optional.of(appointment));
        when(serviceBayRepository.lockActiveBays()).thenReturn(List.of(mock(ServiceBay.class)));
        when(appointmentRepository
                .countByAppointmentDateGreaterThanEqualAndAppointmentDateLessThanAndIdNotAndStatusIn(
                        any(LocalDateTime.class), any(LocalDateTime.class), eq(id), anyList()))
                .thenReturn(1L);

        BusinessException full = assertThrows(BusinessException.class,
                () -> appointmentService.reschedule(id, futureSlot().plusDays(1)));
        assertEquals("SLOT_FULL", full.getCode());

        BusinessException invalidSlot = assertThrows(BusinessException.class,
                () -> appointmentService.reschedule(id, futureSlot().plusDays(1).withMinute(45)));
        assertEquals("INVALID_SLOT", invalidSlot.getCode());
    }

    @Test
    void arrivedAppointmentsCannotBeCancelledOrRescheduled() {
        UUID id = UUID.randomUUID();
        Appointment appointment = new Appointment();
        appointment.setId(id);
        appointment.setCustomerId(customerId);
        appointment.setStatus("ARRIVED");
        when(appointmentRepository.findByIdForUpdate(id)).thenReturn(Optional.of(appointment));

        BusinessException cancel = assertThrows(BusinessException.class,
                () -> appointmentService.cancel(id, customerId));
        BusinessException reschedule = assertThrows(BusinessException.class,
                () -> appointmentService.reschedule(id, futureSlot()));

        assertEquals("APPOINTMENT_INVALID_STATE", cancel.getCode());
        assertEquals("APPOINTMENT_INVALID_STATE", reschedule.getCode());
        verify(appointmentRepository, never()).save(any());
    }

    @Test
    void appointmentListEnrichesCustomerAndVehicleDisplayFields() {
        Appointment appointment = new Appointment();
        appointment.setVin(vin);
        appointment.setCustomerId(customerId);
        appointment.setAppointmentDate(futureSlot());
        when(appointmentRepository.findAll()).thenReturn(List.of(appointment));
        CustomerVehicle vehicle = new CustomerVehicle();
        vehicle.setVin(vin);
        vehicle.setCustomerName("Nguyễn Văn An");
        vehicle.setCustomerPhone("0908111222");
        vehicle.setBrand("Toyota");
        vehicle.setModel("Vios");
        when(customerVehicleRepository.findByVinIn(List.of(vin))).thenReturn(List.of(vehicle));

        var result = appointmentService.getAppointmentViews(null);

        assertEquals(1, result.size());
        assertEquals("Nguyễn Văn An", result.get(0).customerName());
        assertEquals("0908111222", result.get(0).customerPhone());
        assertEquals("Toyota Vios", result.get(0).vehicleModel());
    }

    private LocalDateTime futureSlot() {
        return LocalDateTime.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh"))
                .plusDays(1).withHour(10).withMinute(0).withSecond(0).withNano(0);
    }
}