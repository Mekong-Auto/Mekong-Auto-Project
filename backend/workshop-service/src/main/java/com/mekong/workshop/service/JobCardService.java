package com.mekong.workshop.service;

import com.mekong.workshop.entity.Appointment;
import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.repository.AppointmentRepository;
import com.mekong.workshop.repository.JobCardRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.UUID;

@Service
public class JobCardService {

    private final JobCardRepository jobCardRepository;
    private final AppointmentRepository appointmentRepository;

    public JobCardService(JobCardRepository jobCardRepository, AppointmentRepository appointmentRepository) {
        this.jobCardRepository = jobCardRepository;
        this.appointmentRepository = appointmentRepository;
    }

    public JobCard create(JobCard jobCard) {
        if (jobCard.getJobCardNumber() == null || jobCard.getJobCardNumber().isBlank()) {
            jobCard.setJobCardNumber("JC-" + LocalDateTime.now().format(DateTimeFormatter.BASIC_ISO_DATE)
                    + "-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase());
        }
        if (jobCard.getStatus() == null || jobCard.getStatus().isBlank()) {
            jobCard.setStatus("INTAKE");
        }
        if (jobCard.getServiceType() == null || jobCard.getServiceType().isBlank()) {
            jobCard.setServiceType("GENERAL_REPAIR");
        }
        if (jobCard.getCreatedAt() == null) {
            jobCard.setCreatedAt(LocalDateTime.now());
        }
        if (jobCard.getStartTime() == null) {
            jobCard.setStartTime(LocalDateTime.now());
        }
        if (jobCard.getIntakeImages() == null) {
            jobCard.setIntakeImages("[]");
        }
        return jobCardRepository.save(jobCard);
    }

    public JobCard createFromAppointment(UUID appointmentId, JobCard jobCard) {
        Appointment appointment = appointmentRepository.findById(appointmentId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Appointment not found"));

        jobCard.setVin(appointment.getVin());
        jobCard.setCustomerId(appointment.getCustomerId());
        return create(jobCard);
    }

    public List<JobCard> getAll() {
        return jobCardRepository.findAll();
    }

    public List<JobCard> getByVin(String vin) {
        return jobCardRepository.findByVin(vin);
    }

    public JobCard get(UUID id) {
        return jobCardRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Job card not found"));
    }

    public JobCard updateStatus(UUID id, String status) {
        JobCard jobCard = get(id);
        if (status == null || status.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Status is required");
        }
        String normalizedStatus = status.toUpperCase(java.util.Locale.ROOT);
        if (!List.of("INTAKE", "QUOTED", "CUSTOMER_APPROVED", "IN_PROGRESS", "QC_PENDING",
                "QC_PASSED", "PAYMENT_PENDING", "COMPLETED", "CLOSED").contains(normalizedStatus)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Invalid job card status: " + status);
        }
        jobCard.setStatus(normalizedStatus);
        if ("COMPLETED".equals(normalizedStatus) || "CLOSED".equals(normalizedStatus)) {
            jobCard.setEndTime(LocalDateTime.now());
        }
        return jobCardRepository.save(jobCard);
    }
}
