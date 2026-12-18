package com.mekong.workshop.repository;

import com.mekong.workshop.entity.JobCardIntakePhoto;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface JobCardIntakePhotoRepository extends JpaRepository<JobCardIntakePhoto, UUID> {

    List<JobCardIntakePhoto> findByJobCardIdOrderByCreatedAtAsc(UUID jobCardId);

    List<JobCardIntakePhoto> findByJobCardIdInOrderByCreatedAtAsc(List<UUID> jobCardIds);

    long countByJobCardId(UUID jobCardId);
}
