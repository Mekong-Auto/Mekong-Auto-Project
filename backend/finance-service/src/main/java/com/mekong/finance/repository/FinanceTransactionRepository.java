package com.mekong.finance.repository;

import com.mekong.finance.domain.PaymentMethod;
import com.mekong.finance.domain.PaymentPurpose;
import com.mekong.finance.entity.FinanceTransaction;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface FinanceTransactionRepository extends JpaRepository<FinanceTransaction, UUID> {

    interface CollectionBreakdownRow {
        PaymentMethod getPaymentMethod();
        PaymentPurpose getPaymentPurpose();
        BigDecimal getTotalAmount();
        long getTxCount();
    }

    Optional<FinanceTransaction> findByIdempotencyKey(String idempotencyKey);

    List<FinanceTransaction> findByInvoiceIdOrderByTransactionDateAscTransactionIdAsc(UUID invoiceId);

    @Query("""
            select t.paymentMethod as paymentMethod,
                   t.paymentPurpose as paymentPurpose,
                   sum(t.amount) as totalAmount,
                   count(t) as txCount
            from FinanceTransaction t
            where t.status = com.mekong.finance.domain.TransactionStatus.CONFIRMED
              and t.currency = 'VND'
              and t.transactionDate >= :fromUtc
              and t.transactionDate < :toUtc
            group by t.paymentMethod, t.paymentPurpose
            """)
    List<CollectionBreakdownRow> summarizeConfirmedVndCollections(
            @Param("fromUtc") LocalDateTime fromUtc,
            @Param("toUtc") LocalDateTime toUtc);
}
