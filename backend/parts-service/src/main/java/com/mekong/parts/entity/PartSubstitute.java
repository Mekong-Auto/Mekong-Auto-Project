package com.mekong.parts.entity;

import jakarta.persistence.Column;
import jakarta.persistence.EmbeddedId;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.MapsId;
import jakarta.persistence.Table;

import java.util.Objects;

/**
 * Entity ánh xạ bảng public.part_substitutes.
 * Quản lý quan hệ phụ tùng thay thế tương đương khi mã chính hết hàng.
 */
@Entity
@Table(name = "part_substitutes", schema = "public")
public class PartSubstitute {

    @EmbeddedId
    private PartSubstituteId id;

    @ManyToOne(fetch = FetchType.LAZY)
    @MapsId("partId")
    @JoinColumn(name = "part_id", nullable = false)
    private Part part;

    @ManyToOne(fetch = FetchType.LAZY)
    @MapsId("substitutePartId")
    @JoinColumn(name = "substitute_part_id", nullable = false)
    private Part substitutePart;

    @Column(name = "notes", length = 128)
    private String notes;

    public PartSubstitute() {
    }

    public PartSubstitute(PartSubstituteId id, Part part, Part substitutePart, String notes) {
        this.id = id;
        this.part = part;
        this.substitutePart = substitutePart;
        this.notes = notes;
    }

    public static Builder builder() {
        return new Builder();
    }

    public PartSubstituteId getId() {
        return id;
    }

    public void setId(PartSubstituteId id) {
        this.id = id;
    }

    public Part getPart() {
        return part;
    }

    public void setPart(Part part) {
        this.part = part;
    }

    public Part getSubstitutePart() {
        return substitutePart;
    }

    public void setSubstitutePart(Part substitutePart) {
        this.substitutePart = substitutePart;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || getClass() != o.getClass()) return false;
        PartSubstitute that = (PartSubstitute) o;
        return Objects.equals(id, that.id);
    }

    @Override
    public int hashCode() {
        return Objects.hash(id);
    }

    public static class Builder {
        private PartSubstituteId id;
        private Part part;
        private Part substitutePart;
        private String notes;

        public Builder id(PartSubstituteId id) {
            this.id = id;
            return this;
        }

        public Builder part(Part part) {
            this.part = part;
            return this;
        }

        public Builder substitutePart(Part substitutePart) {
            this.substitutePart = substitutePart;
            return this;
        }

        public Builder notes(String notes) {
            this.notes = notes;
            return this;
        }

        public PartSubstitute build() {
            return new PartSubstitute(id, part, substitutePart, notes);
        }
    }
}
