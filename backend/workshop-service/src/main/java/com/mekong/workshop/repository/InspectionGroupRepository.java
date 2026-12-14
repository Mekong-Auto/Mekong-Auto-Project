package com.mekong.workshop.repository;

import com.mekong.workshop.entity.InspectionGroup;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface InspectionGroupRepository extends JpaRepository<InspectionGroup, String> {
    List<InspectionGroup> findByActiveTrueOrderBySortOrderAscCodeAsc();

    List<InspectionGroup> findAllByOrderBySortOrderAscCodeAsc();
}
