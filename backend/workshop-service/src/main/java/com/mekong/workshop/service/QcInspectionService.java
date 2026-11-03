package com.mekong.workshop.service;

import com.mekong.workshop.entity.QcInspection;
import com.mekong.workshop.repository.QcInspectionRepository;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@Service
public class QcInspectionService {

    private final QcInspectionRepository inspectionRepository;

    public QcInspectionService(QcInspectionRepository inspectionRepository) {
        this.inspectionRepository = inspectionRepository;
    }

    public QcInspection create(QcInspection inspection) {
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
