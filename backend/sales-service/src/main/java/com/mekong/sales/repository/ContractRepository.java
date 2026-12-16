package com.mekong.sales.repository;

import com.mekong.sales.entity.ContractStatus;
import com.mekong.sales.entity.SalesContract;
import jakarta.persistence.LockModeType;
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

public interface ContractRepository extends JpaRepository<SalesContract, UUID>, JpaSpecificationExecutor<SalesContract> {
    boolean existsByVinAndContractStatusNot(String vin, ContractStatus status);
    List<SalesContract> findAllByVinInAndContractStatusNot(Collection<String> vins, ContractStatus status);

    Optional<SalesContract> findByIdAndSalesStaffId(UUID id, UUID staff);
    Optional<SalesContract> findByIdAndCustomerId(UUID id, UUID customerId);
    Page<SalesContract> findByCustomerId(UUID customerId, Pageable pageable);
    Page<SalesContract> findByCustomerIdAndContractStatus(UUID customerId, ContractStatus contractStatus, Pageable pageable);
    long countByCustomerId(UUID customerId);
    long countByCustomerIdAndContractStatus(UUID customerId, ContractStatus contractStatus);
    boolean existsByReservationId(UUID reservationId);
    boolean existsByReservationIdAndContractStatusNot(UUID reservationId, ContractStatus status);
    boolean existsByVin(String vin);

    @Query(value = """
            SELECT coalesce(max(CAST(right(contract_number, 4) AS integer)), 0)
            FROM public.sales_contracts WHERE contract_number ~ :pattern
            """, nativeQuery = true)
    int maxContractNumberSuffix(@Param("pattern") String pattern);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from SalesContract c where c.id = :id")
    Optional<SalesContract> lockById(@Param("id") UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from SalesContract c where c.id = :id and c.salesStaffId = :staff")
    Optional<SalesContract> lockByIdAndOwner(@Param("id") UUID id, @Param("staff") UUID staff);
}
