package com.mekong.workshop.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.UUID;

@Entity
@Table(name = "job_card_intake_photos")
@Getter
@Setter
@NoArgsConstructor
public class JobCardIntakePhoto {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "job_card_id", nullable = false)
    private UUID jobCardId;

    @Column(name = "object_key", nullable = false, length = 500)
    private String objectKey;

    @Column(name = "photo_url", nullable = false, length = 1000)
    private String photoUrl;

    @Column(name = "content_type", nullable = false, length = 32)
    private String contentType;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;

    public JobCardIntakePhoto(UUID jobCardId, String objectKey, String photoUrl, String contentType) {
        this.jobCardId = jobCardId;
        this.objectKey = objectKey;
        this.photoUrl = photoUrl;
        this.contentType = contentType;
        this.createdAt = OffsetDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh"));
    }
}
