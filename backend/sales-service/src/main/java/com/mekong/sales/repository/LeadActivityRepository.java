package com.mekong.sales.repository;

import com.mekong.sales.entity.LeadActivity;
import java.time.OffsetDateTime;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface LeadActivityRepository extends JpaRepository<LeadActivity, UUID>, JpaSpecificationExecutor<LeadActivity> {
    @Query("select max(a.occurredAt) from LeadActivity a where a.leadId = :leadId")
    OffsetDateTime latestOccurredAt(@Param("leadId") UUID leadId);
}
