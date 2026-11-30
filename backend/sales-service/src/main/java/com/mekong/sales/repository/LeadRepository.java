package com.mekong.sales.repository;

import com.mekong.sales.entity.Lead;
import jakarta.persistence.LockModeType;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;

public interface LeadRepository extends JpaRepository<Lead, UUID>, JpaSpecificationExecutor<Lead> {
    @Query(value = """
            SELECT coalesce(max(CAST(right(lead_code, 4) AS integer)), 0)
            FROM public.leads
            WHERE lead_code ~ :pattern
            """, nativeQuery = true)
    int maxLeadCodeSuffix(@Param("pattern") String pattern);

    boolean existsByLeadCode(String leadCode);

    Optional<Lead> findByLeadIdAndAssignedSalesStaffId(UUID leadId, UUID assignedSalesStaffId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select l from Lead l where l.leadId = :id")
    Optional<Lead> lockById(@Param("id") UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select l from Lead l where l.leadId = :id and l.assignedSalesStaffId = :owner")
    Optional<Lead> lockByIdAndOwner(@Param("id") UUID id, @Param("owner") UUID owner);
}
