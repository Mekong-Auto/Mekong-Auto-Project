package com.mekong.workshop.repository;

import com.mekong.workshop.entity.RecallCampaignEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.*;

public interface RecallCampaignRepository extends JpaRepository<RecallCampaignEntity, UUID> {
    List<RecallCampaignEntity> findByStatus(String status);

    Optional<RecallCampaignEntity> findByCampaignCodeIgnoreCase(String campaignCode);
}
