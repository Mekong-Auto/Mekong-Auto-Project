package com.mekong.sales.repository;

import com.mekong.sales.entity.VinReservation;
import com.mekong.sales.entity.VinReservationStatus;
import jakarta.persistence.LockModeType;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;

public interface VinReservationRepository extends JpaRepository<VinReservation, UUID>, JpaSpecificationExecutor<VinReservation> {
    Optional<VinReservation> findByIdAndSalesStaffId(UUID id, UUID staff);
    boolean existsByQuotationIdAndStatusIn(UUID quotationId, Collection<VinReservationStatus> statuses);
    boolean existsByVinAndStatusIn(String vin, Collection<VinReservationStatus> statuses);
    List<VinReservation> findAllByVinInAndStatusIn(Collection<String> vins, Collection<VinReservationStatus> statuses);

    boolean existsByDepositIdAndIdNot(UUID depositId, UUID id);

    @Query("""
            select count(r) > 0 from VinReservation r
            where r.vin = :vin and r.status = com.mekong.sales.entity.VinReservationStatus.PENDING_DEPOSIT
              and r.expiresAt < :now
              and exists (select 1 from SalesContract c where c.reservationId = r.id
                          and c.contractStatus <> com.mekong.sales.entity.ContractStatus.CANCELLED)
            """)
    boolean existsProtectedExpiredHold(@Param("vin") String vin, @Param("now") java.time.OffsetDateTime now);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from VinReservation r where r.id = :id")
    Optional<VinReservation> lockById(@Param("id") UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from VinReservation r where r.id = :id and r.salesStaffId = :staff")
    Optional<VinReservation> lockByIdAndOwner(@Param("id") UUID id, @Param("staff") UUID staff);
}
