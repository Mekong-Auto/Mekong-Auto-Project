package com.mekong.sales.repository;

import com.mekong.sales.entity.LeadAssignment;
import java.time.Instant;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface LeadAssignmentRepository extends JpaRepository<LeadAssignment, UUID> {
    Page<LeadAssignment> findByLeadId(UUID leadId, Pageable pageable);

    @Query(value = """
            SELECT GREATEST(
                clock_timestamp(),
                COALESCE(MAX(assigned_at) + interval '1 microsecond', clock_timestamp())
            )
            FROM public.lead_assignments
            WHERE lead_id = :leadId
            """, nativeQuery = true)
    Instant nextAssignedAt(@Param("leadId") UUID leadId);
}
