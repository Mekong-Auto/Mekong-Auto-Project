package com.mekong.vehicle.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import jakarta.persistence.LockModeType;
import java.util.Optional;

/**
 * Repository xử lý khóa dòng (Row-level locking / PESSIMISTIC_WRITE)
 * Tận dụng tính năng khóa dòng nâng cao của SQL Server 2022 Developer:
 * SELECT ... WITH (UPDLOCK, ROWLOCK)
 * Nhằm giải quyết triệt để tình huống 2 Tư vấn viên (CAR_SALES_STAFF) cùng giữ 1 số khung (VIN) đồng thời.
 */
@Repository
public interface VehicleRepository extends JpaRepository<com.mekong.vehicle.entity.VehicleEntity, String> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT v FROM VehicleEntity v WHERE v.vin = :vin")
    Optional<com.mekong.vehicle.entity.VehicleEntity> findByVinForUpdate(@Param("vin") String vin);
}

