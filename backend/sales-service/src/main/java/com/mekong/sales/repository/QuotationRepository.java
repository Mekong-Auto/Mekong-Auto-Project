package com.mekong.sales.repository;

import com.mekong.sales.entity.SalesQuotation;
import jakarta.persistence.LockModeType;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;

public interface QuotationRepository extends JpaRepository<SalesQuotation, UUID>, JpaSpecificationExecutor<SalesQuotation> {
    @Query(value = """
            SELECT coalesce(max(CAST(right(quotation_code, 4) AS integer)), 0)
            FROM public.sales_quotations
            WHERE quotation_code ~ :pattern
            """, nativeQuery = true)
    int maxCodeSuffix(@Param("pattern") String pattern);
    boolean existsByQuotationCode(String quotationCode);
    boolean existsByLeadId(UUID leadId);

    Optional<SalesQuotation> findByIdAndSalesStaffId(UUID id, UUID salesStaffId);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select q from SalesQuotation q where q.id = :id")
    Optional<SalesQuotation> lockById(@Param("id") UUID id);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select q from SalesQuotation q where q.id = :id and q.salesStaffId = :owner")
    Optional<SalesQuotation> lockByIdAndOwner(@Param("id") UUID id, @Param("owner") UUID owner);
}
