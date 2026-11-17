package com.mekong.parts.repository;

import com.mekong.parts.entity.PartPOItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface PartPOItemRepository extends JpaRepository<PartPOItem, Integer> {

    List<PartPOItem> findByTargetJobCardId(UUID targetJobCardId);

    List<PartPOItem> findByPurchaseOrder_PoId(UUID poId);
}
