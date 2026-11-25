package com.mekong.sales.repository;

import com.mekong.sales.entity.BankLoanDossier;
import com.mekong.sales.entity.BankLoanDossierStatus;
import jakarta.persistence.LockModeType;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface BankLoanDossierRepository extends JpaRepository<BankLoanDossier, UUID>, JpaSpecificationExecutor<BankLoanDossier> {
    Optional<BankLoanDossier> findByContractId(UUID contractId);
    List<BankLoanDossier> findByContractIdOrderByCreatedAtDescIdAsc(UUID contractId);

    boolean existsByContractIdAndStatusNotIn(UUID contractId, Collection<BankLoanDossierStatus> statuses);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select d from BankLoanDossier d where d.contractId = :contractId")
    Optional<BankLoanDossier> lockByContractId(@Param("contractId") UUID contractId);
}
