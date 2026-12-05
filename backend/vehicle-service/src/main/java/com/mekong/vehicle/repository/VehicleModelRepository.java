package com.mekong.vehicle.repository;

import com.mekong.vehicle.entity.VehicleModelEntity;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface VehicleModelRepository extends JpaRepository<VehicleModelEntity, Integer> {
    List<VehicleModelEntity> findAllByActiveTrueOrderByModelNameAsc();
}
