package com.mekong.workshop.repository;

import com.mekong.workshop.entity.CustomerVehicle;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface CustomerVehicleRepository extends JpaRepository<CustomerVehicle, String> {
}
