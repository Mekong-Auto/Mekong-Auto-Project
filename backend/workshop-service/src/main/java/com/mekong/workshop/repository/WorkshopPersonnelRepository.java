package com.mekong.workshop.repository;

import com.mekong.workshop.entity.WorkshopPersonnel;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface WorkshopPersonnelRepository extends JpaRepository<WorkshopPersonnel, UUID> {
}
