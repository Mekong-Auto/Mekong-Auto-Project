package com.mekong.workshop.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Entity
@Table(name = "service_bays")
@Getter
@NoArgsConstructor
public class ServiceBay {

    @Id
    @Column(name = "bay_id")
    private Short id;

    @Column(name = "bay_number", nullable = false, length = 16)
    private String bayNumber;

    @Column(name = "is_active", nullable = false)
    private boolean active;
}
