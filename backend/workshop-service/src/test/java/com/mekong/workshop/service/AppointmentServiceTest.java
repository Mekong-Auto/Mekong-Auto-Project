package com.mekong.workshop.service;

import com.mekong.workshop.entity.Appointment;
import com.mekong.workshop.entity.CustomerVehicle;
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
        appointment.setAppointmentDate(LocalDateTime.now().plusDays(1));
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
        appointment.setAppointmentDate(LocalDateTime.now().plusDays(1));
        appointment.setServiceType("GENERAL_REPAIR");
        appointment.setStatus("ARRIVED");
        appointment.setServiceAdvisorId(UUID.randomUUID());
        CustomerVehicle vehicle = new CustomerVehicle();
        vehicle.setVin(vin);
        vehicle.setCustomerId(customerId);
        when(customerVehicleRepository.findById(vin)).thenReturn(Optional.of(vehicle));
        when(serviceBayRepository.countByActiveTrue()).thenReturn(10L);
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
        appointment.setAppointmentDate(LocalDateTime.now().plusDays(1));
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
        when(appointmentRepository.findById(appointmentId)).thenReturn(Optional.of(appointment));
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
        when(appointmentRepository.findById(appointmentId)).thenReturn(Optional.of(appointment));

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
        when(appointmentRepository.findById(appointmentId)).thenReturn(Optional.of(appointment));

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
        appointment.setAppointmentDate(LocalDateTime.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh")).plusDays(1).withMinute(30).withSecond(0).withNano(0));
        appointment.setServiceType("GENERAL_REPAIR");
        CustomerVehicle vehicle = new CustomerVehicle();
        vehicle.setVin(vin);
        vehicle.setCustomerId(customerId);
        when(customerVehicleRepository.findById(vin)).thenReturn(Optional.of(vehicle));
        when(serviceBayRepository.countByActiveTrue()).thenReturn(2L);
        when(appointmentRepository.countByAppointmentDateGreaterThanEqualAndAppointmentDateLessThanAndStatusNot(
                any(LocalDateTime.class), any(LocalDateTime.class), eq("CANCELLED"))).thenReturn(2L);

        BusinessException exception = assertThrows(BusinessException.class,
                () -> appointmentService.createAppointment(appointment, customerId));

        assertEquals("SLOT_FULL", exception.getCode());
        verify(appointmentRepository, never()).save(any());
    }

    @Test
    void customerBookingReturnsWorkshopNotReadyWhenNoActiveBays() {
        Appointment appointment = new Appointment();
        appointment.setVin(vin);
        appointment.setAppointmentDate(LocalDateTime.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh")).plusDays(1).withMinute(30).withSecond(0).withNano(0));
        appointment.setServiceType("GENERAL_REPAIR");
        CustomerVehicle vehicle = new CustomerVehicle();
        vehicle.setVin(vin);
        vehicle.setCustomerId(customerId);
        when(customerVehicleRepository.findById(vin)).thenReturn(Optional.of(vehicle));
        when(serviceBayRepository.countByActiveTrue()).thenReturn(0L);

        BusinessException exception = assertThrows(BusinessException.class,
                () -> appointmentService.createAppointment(appointment, customerId));

        assertEquals("WORKSHOP_NOT_READY", exception.getCode());
        verify(appointmentRepository, never()).save(any());
    }
}