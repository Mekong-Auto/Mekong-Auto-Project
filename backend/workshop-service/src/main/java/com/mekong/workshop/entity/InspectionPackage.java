package com.mekong.workshop.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "inspection_packages")
@Getter
@Setter
@NoArgsConstructor
public class InspectionPackage {
    @Id
    @Column(length = 32)
    private String code;

    @Column(nullable = false, length = 128)
    private String name;

    @Column(nullable = false, length = 1000)
    private String summary;

    @Column(name = "selection_mode", nullable = false, length = 16)
    private String selectionMode;

    @Column(name = "min_systems", nullable = false)
    private Integer minSystems;

    @Column(name = "included_systems", nullable = false)
    private Integer includedSystems;

    @Column(name = "base_price", nullable = false, precision = 15, scale = 2)
    private BigDecimal basePrice;

    @Column(name = "extra_system_price", nullable = false, precision = 15, scale = 2)
    private BigDecimal extraSystemPrice;

    @Column(name = "repair_discount_percent", nullable = false, precision = 5, scale = 2)
    private BigDecimal repairDiscountPercent;

    @org.hibernate.annotations.JdbcTypeCode(org.hibernate.type.SqlTypes.JSON)
    @Column(name = "included_system_codes", nullable = false, columnDefinition = "jsonb")
    private List<String> includedSystemCodes = new ArrayList<>();

    @Column(name = "duration_minutes", nullable = false)
    private Integer durationMinutes;

    @Column(nullable = false)
    private boolean active = true;

    @Column(name = "active_from")
    private LocalDate activeFrom;

    @Column(name = "active_to")
    private LocalDate activeTo;
}
