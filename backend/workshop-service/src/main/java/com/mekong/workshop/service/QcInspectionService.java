package com.mekong.workshop.service;

import com.mekong.workshop.entity.QcInspection;
import com.mekong.workshop.repository.QcInspectionRepository;
import com.mekong.workshop.repository.JobCardRepository;
import com.mekong.workshop.entity.JobCard;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@Service
public class QcInspectionService {

    private final QcInspectionRepository inspectionRepository;
    private final JobCardRepository jobCardRepository;

    public QcInspectionService(QcInspectionRepository inspectionRepository,
                               JobCardRepository jobCardRepository) {
        this.inspectionRepository = inspectionRepository;
        this.jobCardRepository = jobCardRepository;
    }

    public QcInspection create(QcInspection inspection) {
        if (inspection.getJobCardId() == null || !jobCardRepository.existsById(inspection.getJobCardId())) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Job card not found");
        }
        if (inspection.getInspectedAt() == null) {
            inspection.setInspectedAt(LocalDateTime.now());
        }
        if (inspection.getTestDriveRequired() == null) {
            inspection.setTestDriveRequired(false);
        }
        return inspectionRepository.save(inspection);
    }

    public List<QcInspection> getByJobCard(UUID jobCardId) {
        return inspectionRepository.findByJobCardId(jobCardId);
    }
}
