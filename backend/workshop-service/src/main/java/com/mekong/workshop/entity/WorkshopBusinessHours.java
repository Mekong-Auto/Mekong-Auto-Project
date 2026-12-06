package com.mekong.workshop.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalTime;

@Entity
@Table(name = "workshop_business_hours")
@Data
@NoArgsConstructor
public class WorkshopBusinessHours {
    @Id
    @Column(nullable = false)
    private Short weekday;

    @Column(name = "is_open", nullable = false)
    private boolean open;

    @Column(name = "open_at")
    private LocalTime openAt;

    @Column(name = "close_at")
    private LocalTime closeAt;
}
