package com.mekong.vehicle.repository;

import com.mekong.vehicle.entity.VehicleModel;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface VehicleModelRepository extends JpaRepository<VehicleModel, Integer> {
    List<VehicleModel> findByActiveTrueOrderByModelNameAscIdAsc();
}
