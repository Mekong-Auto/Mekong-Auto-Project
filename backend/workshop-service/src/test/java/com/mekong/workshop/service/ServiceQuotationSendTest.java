package com.mekong.workshop.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.entity.ServiceQuotation;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.JobTaskRepository;
import com.mekong.workshop.repository.ServiceQuotationRepository;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.*;

class ServiceQuotationSendTest {

    private final ServiceQuotationRepository quotationRepository = mock(ServiceQuotationRepository.class);
    private final ServiceQuotationService service = new ServiceQuotationService(
            quotationRepository, mock(JobTaskRepository.class), mock(JobCardRepository.class), new ObjectMapper());

    @Test
    void sendsDraftQuotationToCustomer() {
        UUID quotationId = UUID.randomUUID();
        ServiceQuotation quotation = new ServiceQuotation();
        quotation.setId(quotationId);
        quotation.setStatus("DRAFT");
        when(quotationRepository.findById(quotationId)).thenReturn(Optional.of(quotation));
        when(quotationRepository.save(quotation)).thenReturn(quotation);

        ServiceQuotation sent = service.send(quotationId);

        assertEquals("SENT_TO_CUSTOMER", sent.getStatus());
        verify(quotationRepository).save(quotation);
    }

    @Test
    void rejectsSendingQuotationThatIsNotDraft() {
        UUID quotationId = UUID.randomUUID();
        ServiceQuotation quotation = new ServiceQuotation();
        quotation.setId(quotationId);
        quotation.setStatus("APPROVED");
        when(quotationRepository.findById(quotationId)).thenReturn(Optional.of(quotation));

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class, () -> service.send(quotationId));

        assertEquals(HttpStatus.CONFLICT, exception.getStatusCode());
        verify(quotationRepository, never()).save(any());
    }
}
