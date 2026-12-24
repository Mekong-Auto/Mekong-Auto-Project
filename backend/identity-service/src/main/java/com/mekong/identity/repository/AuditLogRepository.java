package com.mekong.identity.repository;

import com.mekong.identity.entity.AuditLogEntity;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDateTime;
import java.util.List;

public interface AuditLogRepository extends JpaRepository<AuditLogEntity, Long> {
    List<AuditLogEntity> findTop50ByEntityNameAndEntityIdOrderByCreatedAtDesc(String entityName, String entityId);
    Page<AuditLogEntity> findByActionOrderByCreatedAtDesc(String action, Pageable pageable);
    long countByActionAndCreatedAtAfter(String action, LocalDateTime since);
}
