package com.mekong.workshop.repository;

import com.mekong.workshop.entity.InspectionReportItem;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface InspectionReportItemRepository extends JpaRepository<InspectionReportItem, UUID> {
    List<InspectionReportItem> findByInspectionReportIdOrderBySystemGroupCodeAscItemNameAsc(UUID reportId);
}
