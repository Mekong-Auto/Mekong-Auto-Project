package com.mekong.workshop.repository;

import com.mekong.workshop.entity.WorkshopHoliday;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;

public interface WorkshopHolidayRepository extends JpaRepository<WorkshopHoliday, LocalDate> {
}
