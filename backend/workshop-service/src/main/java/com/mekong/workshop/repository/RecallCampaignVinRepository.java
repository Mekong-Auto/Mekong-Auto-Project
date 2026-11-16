package com.mekong.workshop.repository;

import com.mekong.workshop.entity.RecallCampaignVin;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.*;

public interface RecallCampaignVinRepository extends JpaRepository<RecallCampaignVin, UUID> {
    List<RecallCampaignVin> findByCampaignId(UUID campaignId);
    List<RecallCampaignVin> findByCampaignIdAndInvitedFalse(UUID campaignId);
    List<RecallCampaignVin> findByVinAndResolvedFalseAndCampaignIdIn(String vin, List<UUID> campaignIds);
}
