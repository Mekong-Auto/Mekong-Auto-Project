package com.mekong.workshop.service;

import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.repository.AppointmentRepository;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.QcInspectionRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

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

    @InjectMocks
    private JobCardService jobCardService;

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
}
