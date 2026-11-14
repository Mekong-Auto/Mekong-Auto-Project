package com.mekong.workshop.service;

import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.QcInspection;
import com.mekong.workshop.entity.ServiceQuotation;
import com.mekong.workshop.dto.InvoiceDTO;
import com.mekong.workshop.repository.AppointmentRepository;
import com.mekong.workshop.repository.CustomerVehicleRepository;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.repository.QcInspectionRepository;
import com.mekong.workshop.repository.ServiceQuotationRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.util.Optional;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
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

    @Mock
    private ServiceQuotationRepository serviceQuotationRepository;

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

    @Test
    void checkoutCreatesInvoiceDtoAndMovesJobCardToPaymentPending() {
        UUID jobCardId = UUID.randomUUID();
        JobCard jobCard = jobCard(jobCardId, "QC_PASSED");
        ServiceQuotation quotation = approvedQuotation(jobCardId);
        when(jobCardRepository.findById(jobCardId)).thenReturn(Optional.of(jobCard));
        when(serviceQuotationRepository.findByJobCardIdAndStatus(jobCardId, "APPROVED"))
                .thenReturn(List.of(quotation));
        when(qcInspectionRepository.findByJobCardId(jobCardId)).thenReturn(List.of(passedInspection(jobCardId)));
        when(jobCardRepository.save(jobCard)).thenReturn(jobCard);

        InvoiceDTO invoice = jobCardService.checkout(jobCardId);

        assertEquals("PAYMENT_PENDING", jobCard.getStatus());
        assertEquals(quotation.getGrandTotal(), invoice.totalAmount());
        assertEquals(quotation.getTotalLaborCost().add(quotation.getTotalPartsCost()), invoice.subtotal());
        assertEquals(jobCardId, invoice.jobCardId());
        verify(jobCardRepository).save(jobCard);
    }

    @Test
    void checkoutFailsWhenQcHasNotPassed() {
        UUID jobCardId = UUID.randomUUID();
        JobCard jobCard = jobCard(jobCardId, "QC_PASSED");
        when(jobCardRepository.findById(jobCardId)).thenReturn(Optional.of(jobCard));
        when(serviceQuotationRepository.findByJobCardIdAndStatus(jobCardId, "APPROVED"))
                .thenReturn(List.of(approvedQuotation(jobCardId)));
        when(qcInspectionRepository.findByJobCardId(jobCardId)).thenReturn(List.of());

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class, () -> jobCardService.checkout(jobCardId));

        assertEquals(HttpStatus.BAD_REQUEST, exception.getStatusCode());
        assertEquals("Checkout requires a PASSED QC inspection", exception.getReason());
        verify(jobCardRepository, never()).save(jobCard);
    }

    @Test
    void checkoutIsIdempotentWhenCalledAgainAfterJobCardIsCompleted() {
        UUID jobCardId = UUID.randomUUID();
        JobCard jobCard = jobCard(jobCardId, "QC_PASSED");
        ServiceQuotation quotation = approvedQuotation(jobCardId);
        when(jobCardRepository.findById(jobCardId)).thenReturn(Optional.of(jobCard));
        when(serviceQuotationRepository.findByJobCardIdAndStatus(jobCardId, "APPROVED"))
                .thenReturn(List.of(quotation));
        when(qcInspectionRepository.findByJobCardId(jobCardId)).thenReturn(List.of(passedInspection(jobCardId)));
        when(jobCardRepository.save(jobCard)).thenReturn(jobCard);

        InvoiceDTO first = jobCardService.checkout(jobCardId);
        jobCard.setStatus("COMPLETED");
        InvoiceDTO second = jobCardService.checkout(jobCardId);

        assertEquals(first, second);
        assertEquals(quotation.getGrandTotal(), second.totalAmount());
        verify(jobCardRepository, times(1)).save(jobCard);
    }

    private JobCard jobCard(UUID id, String status) {
        JobCard jobCard = new JobCard();
        jobCard.setId(id);
        jobCard.setJobCardNumber("JC-DEMO-001");
        jobCard.setCustomerId(UUID.randomUUID());
        jobCard.setStatus(status);
        return jobCard;
    }

    private ServiceQuotation approvedQuotation(UUID jobCardId) {
        ServiceQuotation quotation = new ServiceQuotation();
        quotation.setId(UUID.randomUUID());
        quotation.setJobCardId(jobCardId);
        quotation.setTotalLaborCost(new java.math.BigDecimal("100.00"));
        quotation.setTotalPartsCost(new java.math.BigDecimal("50.00"));
        quotation.setTaxAmount(new java.math.BigDecimal("15.00"));
        quotation.setGrandTotal(new java.math.BigDecimal("165.00"));
        quotation.setCustomerApprovedAt(java.time.LocalDateTime.now());
        quotation.setStatus("APPROVED");
        return quotation;
    }

    private QcInspection passedInspection(UUID jobCardId) {
        QcInspection inspection = new QcInspection();
        inspection.setJobCardId(jobCardId);
        inspection.setResult("PASSED");
        return inspection;
    }
}
