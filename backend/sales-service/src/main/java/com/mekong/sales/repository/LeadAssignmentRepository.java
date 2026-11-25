package com.mekong.sales.repository;

import com.mekong.sales.entity.LeadAssignment;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface LeadAssignmentRepository extends JpaRepository<LeadAssignment, UUID> { }
