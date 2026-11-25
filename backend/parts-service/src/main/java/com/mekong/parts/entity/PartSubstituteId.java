package com.mekong.parts.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;

import java.io.Serializable;
import java.util.Objects;
import java.util.UUID;

/**
 * Composite Primary Key cho bảng public.part_substitutes (part_id, substitute_part_id).
 */
@Embeddable
public class PartSubstituteId implements Serializable {

    private static final long serialVersionUID = 1L;

    @Column(name = "part_id", nullable = false)
    private UUID partId;

    @Column(name = "substitute_part_id", nullable = false)
    private UUID substitutePartId;

    public PartSubstituteId() {
    }

    public PartSubstituteId(UUID partId, UUID substitutePartId) {
        this.partId = partId;
        this.substitutePartId = substitutePartId;
    }

    public UUID getPartId() {
        return partId;
    }

    public void setPartId(UUID partId) {
        this.partId = partId;
    }

    public UUID getSubstitutePartId() {
        return substitutePartId;
    }

    public void setSubstitutePartId(UUID substitutePartId) {
        this.substitutePartId = substitutePartId;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || getClass() != o.getClass()) return false;
        PartSubstituteId that = (PartSubstituteId) o;
        return Objects.equals(partId, that.partId) &&
                Objects.equals(substitutePartId, that.substitutePartId);
    }

    @Override
    public int hashCode() {
        return Objects.hash(partId, substitutePartId);
    }

    @Override
    public String toString() {
        return "PartSubstituteId{" +
                "partId=" + partId +
                ", substitutePartId=" + substitutePartId +
                '}';
    }
}
