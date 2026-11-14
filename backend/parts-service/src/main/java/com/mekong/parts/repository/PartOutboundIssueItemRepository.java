package com.mekong.parts.repository;

import com.mekong.parts.entity.PartOutboundIssueItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

/**
 * Repository quản lý chi tiết các dòng phụ tùng trong phiếu xuất kho (bảng public.part_outbound_issue_items).
 */
@Repository
public interface PartOutboundIssueItemRepository extends JpaRepository<PartOutboundIssueItem, UUID> {

    /**
     * Tra cứu các dòng phụ tùng theo mã phiếu xuất kho.
     */
    List<PartOutboundIssueItem> findByIssueIssueId(UUID issueId);
}
