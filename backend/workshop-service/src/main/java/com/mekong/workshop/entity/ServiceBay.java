package com.mekong.workshop.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Data;
import lombok.NoArgsConstructor;

@Entity
@Table(name = "service_bays")
@Data
@NoArgsConstructor
public class ServiceBay {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "bay_id")
    private Short id;

    @Column(name = "bay_number", nullable = false, length = 16)
    private String bayNumber;

    @Column(name = "bay_type", nullable = false, length = 20)
    private String bayType = "QUICK_SERVICE";

    @Column(name = "is_active", nullable = false)
    private boolean active;
}
