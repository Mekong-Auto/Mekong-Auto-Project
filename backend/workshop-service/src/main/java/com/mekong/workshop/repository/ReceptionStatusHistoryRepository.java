package com.mekong.workshop.repository;

import com.mekong.workshop.entity.ReceptionStatusHistory;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ReceptionStatusHistoryRepository extends JpaRepository<ReceptionStatusHistory, UUID> {
    List<ReceptionStatusHistory> findByReceptionIdOrderByChangedAtAscIdAsc(UUID receptionId);

    List<ReceptionStatusHistory> findByReceptionIdInAndEventTypeOrderByChangedAtDesc(
            List<UUID> receptionIds, String eventType);
}
