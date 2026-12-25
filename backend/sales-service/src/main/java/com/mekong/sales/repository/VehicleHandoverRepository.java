package com.mekong.sales.repository;

import com.mekong.sales.entity.VehicleHandover;
import jakarta.persistence.LockModeType;
import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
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

    @Query(value = """
            select new com.mekong.sales.repository.WorkshopDeliveryProjection(
                h.id, h.contractId, h.status, h.vin, h.handoverDate, h.odometerReading, h.updatedAt,
                c.customerId, cu.userId, cu.fullName, cu.phone)
            from VehicleHandover h
            join SalesContract c on c.id = h.contractId
            join Customer cu on cu.customerId = c.customerId
            where h.status = com.mekong.sales.entity.HandoverStatus.COMPLETED
              and (:vin is null or h.vin = :vin)
              and (:updatedFrom is null or h.updatedAt >= :updatedFrom)
              and (:updatedTo is null or h.updatedAt < :updatedTo)
            """,
            countQuery = """
            select count(h)
            from VehicleHandover h
            join SalesContract c on c.id = h.contractId
            join Customer cu on cu.customerId = c.customerId
            where h.status = com.mekong.sales.entity.HandoverStatus.COMPLETED
              and (:vin is null or h.vin = :vin)
              and (:updatedFrom is null or h.updatedAt >= :updatedFrom)
              and (:updatedTo is null or h.updatedAt < :updatedTo)
            """)
    Page<WorkshopDeliveryProjection> findCompletedWorkshopDeliveries(
            @Param("vin") String vin,
            @Param("updatedFrom") OffsetDateTime updatedFrom,
            @Param("updatedTo") OffsetDateTime updatedTo,
            Pageable pageable);

    @Query("""
            select new com.mekong.sales.repository.WorkshopDeliveryProjection(
                h.id, h.contractId, h.status, h.vin, h.handoverDate, h.odometerReading, h.updatedAt,
                c.customerId, cu.userId, cu.fullName, cu.phone)
            from VehicleHandover h
            join SalesContract c on c.id = h.contractId
            join Customer cu on cu.customerId = c.customerId
            where h.id = :handoverId
              and h.status = com.mekong.sales.entity.HandoverStatus.COMPLETED
            """)
    Optional<WorkshopDeliveryProjection> findCompletedWorkshopDeliveryById(@Param("handoverId") UUID handoverId);

    @Query("""
            select distinct h.vin
            from VehicleHandover h
            where h.vin in :vins
              and h.status = com.mekong.sales.entity.HandoverStatus.COMPLETED
            """)
    List<String> findCompletedVinsByVinIn(@Param("vins") Collection<String> vins);
}
