package com.mekong.workshop.repository;

import com.mekong.workshop.entity.RecallCampaignVin;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;
import java.util.*;

public interface RecallCampaignVinRepository extends JpaRepository<RecallCampaignVin, UUID> {
    List<RecallCampaignVin> findByCampaignId(UUID campaignId);
    List<RecallCampaignVin> findByCampaignIdAndInvitedFalse(UUID campaignId);
    Optional<RecallCampaignVin> findByCampaignIdAndVinIgnoreCase(UUID campaignId, String vin);
    List<RecallCampaignVin> findByVinAndResolvedFalseAndCampaignIdIn(String vin, List<UUID> campaignIds);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select campaignVin from RecallCampaignVin campaignVin where campaignVin.id = :id")
    Optional<RecallCampaignVin> findByIdForUpdate(@Param("id") UUID id);
}
