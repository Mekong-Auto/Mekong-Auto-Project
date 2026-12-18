package com.mekong.workshop.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Entity
@Table(name = "workshop_personnel")
@Data
@NoArgsConstructor
@AllArgsConstructor
public class WorkshopPersonnel {

    @Id
    @Column(name = "personnel_id")
    private UUID id;

    @Column(name = "full_name", nullable = false, length = 100)
    private String fullName;

    @Column(name = "role_code", nullable = false, length = 32)
    private String roleCode;

    @Column(length = 32)
    private String phone;

    @Column(name = "login_username", length = 64)
    private String loginUsername;

    @Column(name = "is_active", nullable = false)
    private boolean active = true;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "skill_tags", nullable = false, columnDefinition = "jsonb")
    private List<String> skillTags = new ArrayList<>();

    public WorkshopPersonnel(UUID id, String fullName, String roleCode) {
        this.id = id;
        this.fullName = fullName;
        this.roleCode = roleCode;
    }

    public WorkshopPersonnel(UUID id, String fullName, String roleCode, String loginUsername) {
        this.id = id;
        this.fullName = fullName;
        this.roleCode = roleCode;
        this.loginUsername = loginUsername;
    }
}
