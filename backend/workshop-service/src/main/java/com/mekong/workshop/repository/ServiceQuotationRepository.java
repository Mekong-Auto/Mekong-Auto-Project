package com.mekong.workshop.repository;

import com.mekong.workshop.entity.ServiceQuotation;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ServiceQuotationRepository extends JpaRepository<ServiceQuotation, UUID> {
    List<ServiceQuotation> findByJobCardId(UUID jobCardId);

    List<ServiceQuotation> findByJobCardIdAndStatus(UUID jobCardId, String status);

    List<ServiceQuotation> findByJobCardIdInAndStatus(List<UUID> jobCardIds, String status);
}
