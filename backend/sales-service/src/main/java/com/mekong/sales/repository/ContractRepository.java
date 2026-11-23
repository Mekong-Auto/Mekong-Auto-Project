package com.mekong.sales.repository;

import com.mekong.sales.entity.ContractStatus;
import com.mekong.sales.entity.SalesContract;
import jakarta.persistence.LockModeType;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ContractRepository extends JpaRepository<SalesContract, UUID>, JpaSpecificationExecutor<SalesContract> {
    Optional<SalesContract> findByIdAndSalesStaffId(UUID id, UUID staff);
    boolean existsByQuotationIdAndContractStatusNot(UUID quotationId, ContractStatus status);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from SalesContract c where c.id = :id")
    Optional<SalesContract> lockById(@Param("id") UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from SalesContract c where c.id = :id and c.salesStaffId = :staff")
    Optional<SalesContract> lockByIdAndOwner(@Param("id") UUID id, @Param("staff") UUID staff);
}
