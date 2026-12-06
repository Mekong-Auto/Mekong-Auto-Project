package com.mekong.workshop.repository;

import com.mekong.workshop.entity.WorkshopBusinessHours;
import org.springframework.data.jpa.repository.JpaRepository;

public interface WorkshopBusinessHoursRepository extends JpaRepository<WorkshopBusinessHours, Short> {
}
