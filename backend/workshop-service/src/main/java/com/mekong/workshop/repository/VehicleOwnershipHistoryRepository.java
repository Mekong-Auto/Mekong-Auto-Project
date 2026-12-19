package com.mekong.workshop.repository;

import com.mekong.workshop.entity.VehicleOwnershipHistory;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface VehicleOwnershipHistoryRepository extends JpaRepository<VehicleOwnershipHistory, UUID> {

    List<VehicleOwnershipHistory> findByVinOrderByTransferredAtDescCreatedAtDesc(String vin);
}
