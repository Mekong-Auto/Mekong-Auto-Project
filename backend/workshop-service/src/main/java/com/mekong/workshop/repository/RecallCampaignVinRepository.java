package com.mekong.workshop.repository;

import com.mekong.workshop.entity.RecallCampaignVin;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.transaction.annotation.Transactional;
import jakarta.persistence.LockModeType;
import java.util.*;

public interface RecallCampaignVinRepository extends JpaRepository<RecallCampaignVin, UUID> {
    List<RecallCampaignVin> findByCampaignId(UUID campaignId);
    List<RecallCampaignVin> findByCampaignIdAndInvitedFalse(UUID campaignId);
    Optional<RecallCampaignVin> findByCampaignIdAndVinIgnoreCase(UUID campaignId, String vin);
    List<RecallCampaignVin> findByVinAndResolvedFalseAndCampaignIdIn(String vin, List<UUID> campaignIds);
    List<RecallCampaignVin> findByVin(String vin);
    long countByCampaignId(UUID campaignId);

    @Modifying
    @Transactional
    @Query(value = """
            INSERT INTO public.recall_campaign_vins
                (id, campaign_id, vin, invited, resolved, completion_status)
            VALUES (gen_random_uuid(), :campaignId, :vin, FALSE, FALSE, 'NOT_STARTED')
            ON CONFLICT (campaign_id, vin) DO NOTHING
            """, nativeQuery = true)
    int insertIfAbsent(@Param("campaignId") UUID campaignId, @Param("vin") String vin);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select campaignVin from RecallCampaignVin campaignVin where campaignVin.id = :id")
    Optional<RecallCampaignVin> findByIdForUpdate(@Param("id") UUID id);
}
