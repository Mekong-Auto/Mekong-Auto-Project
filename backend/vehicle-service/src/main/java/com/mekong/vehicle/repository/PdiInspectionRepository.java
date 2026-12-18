package com.mekong.vehicle.repository;

import com.mekong.vehicle.entity.PdiInspection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PdiInspectionRepository extends JpaRepository<PdiInspection, UUID> {
    List<PdiInspection> findByVinOrderByInspectedAtDescIdDesc(String vin);
}
