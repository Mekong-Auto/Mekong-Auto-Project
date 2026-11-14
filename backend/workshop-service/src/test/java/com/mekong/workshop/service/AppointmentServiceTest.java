package com.mekong.workshop.service;

import com.mekong.workshop.entity.Appointment;
import com.mekong.workshop.repository.AppointmentRepository;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AppointmentServiceTest {

    @Mock
    private AppointmentRepository appointmentRepository;

    @Mock
    private CustomerVehicleRepository customerVehicleRepository;

    @InjectMocks
    private AppointmentService appointmentService;

    @Test
    void createAppointmentRejectsInvalidVinAsBadRequest() {
        Appointment appointment = new Appointment();
        appointment.setCustomerId(UUID.randomUUID());
        appointment.setAppointmentDate(LocalDateTime.now().plusDays(1));
        appointment.setServiceType("GENERAL_REPAIR");
        appointment.setVin("12345678901234567");
        when(customerVehicleRepository.existsById("12345678901234567")).thenReturn(false);

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class, () -> appointmentService.createAppointment(appointment));

        assertEquals(HttpStatus.BAD_REQUEST, exception.getStatusCode());
        verify(appointmentRepository, never()).save(appointment);
    }
}
