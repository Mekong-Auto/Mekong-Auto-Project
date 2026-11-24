package com.mekong.parts.repository;

import com.mekong.parts.entity.PartBackorderHoldAllocation;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface PartBackorderHoldAllocationRepository extends JpaRepository<PartBackorderHoldAllocation, UUID> {

    List<PartBackorderHoldAllocation> findByHoldIdOrderByCreatedAtAsc(UUID holdId);

    List<PartBackorderHoldAllocation> findByReservationId(UUID reservationId);

    boolean existsByReasonContaining(String text);
}
