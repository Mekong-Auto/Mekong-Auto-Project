package com.mekong.workshop.repository;

import com.mekong.workshop.entity.CustomerVehicle;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface CustomerVehicleRepository extends JpaRepository<CustomerVehicle, String> {
    List<CustomerVehicle> findByCustomerId(UUID customerId);

    List<CustomerVehicle> findByCustomerIdIn(List<UUID> customerIds);

    boolean existsByCustomerId(UUID customerId);

    List<CustomerVehicle> findByVinIn(List<String> vins);

    @Query(value = """
            SELECT *
            FROM public.customer_vehicles vehicle
            WHERE regexp_replace(COALESCE(vehicle.customer_phone, ''), '[^0-9]', '', 'g') = :phone
            """, nativeQuery = true)
    List<CustomerVehicle> findByNormalizedCustomerPhone(@Param("phone") String phone);

    @Query(value = """
            SELECT *
            FROM public.customer_vehicles vehicle
            WHERE upper(regexp_replace(COALESCE(vehicle.license_plate, ''), '[^[:alnum:]]', '', 'g')) = :plate
            """, nativeQuery = true)
    List<CustomerVehicle> findByNormalizedLicensePlate(@Param("plate") String plate);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select vehicle from CustomerVehicle vehicle where vehicle.vin = :vin")
    Optional<CustomerVehicle> findByVinForUpdate(@Param("vin") String vin);
}
