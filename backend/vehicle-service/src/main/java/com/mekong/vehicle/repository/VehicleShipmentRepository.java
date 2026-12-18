package com.mekong.vehicle.repository;

import com.mekong.vehicle.entity.VehicleShipment;
import jakarta.persistence.LockModeType;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface VehicleShipmentRepository extends JpaRepository<VehicleShipment, UUID> {
    boolean existsByShipmentCode(String shipmentCode);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from VehicleShipment s where s.id = :id")
    Optional<VehicleShipment> lockById(@Param("id") UUID id);
}
