package com.mekong.workshop.repository;

import com.mekong.workshop.entity.CustomerVehicle;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface CustomerVehicleRepository extends JpaRepository<CustomerVehicle, String> {
    List<CustomerVehicle> findByCustomerId(UUID customerId);

    List<CustomerVehicle> findByVinIn(List<String> vins);
}
