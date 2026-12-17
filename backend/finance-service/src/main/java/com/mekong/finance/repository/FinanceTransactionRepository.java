package com.mekong.finance.repository;

import com.mekong.finance.entity.FinanceTransaction;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface FinanceTransactionRepository extends JpaRepository<FinanceTransaction, UUID> {

    Optional<FinanceTransaction> findByIdempotencyKey(String idempotencyKey);

    List<FinanceTransaction> findByInvoiceIdOrderByTransactionDateAscTransactionIdAsc(UUID invoiceId);
}
