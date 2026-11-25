package com.mekong.sales.repository;

import com.mekong.sales.entity.VehicleHandover;
import jakarta.persistence.LockModeType;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface VehicleHandoverRepository extends JpaRepository<VehicleHandover, UUID>,
        JpaSpecificationExecutor<VehicleHandover> {
    Optional<VehicleHandover> findByContractId(UUID contractId);

    @Query("select h.contractId from VehicleHandover h where h.id = :id")
    Optional<UUID> findContractId(@Param("id") UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select h from VehicleHandover h where h.contractId = :contractId")
    Optional<VehicleHandover> lockByContractId(@Param("contractId") UUID contractId);
}
