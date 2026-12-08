package com.mekong.workshop.repository;

import com.mekong.workshop.entity.ReceptionIntakePhoto;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ReceptionIntakePhotoRepository extends JpaRepository<ReceptionIntakePhoto, UUID> {
    List<ReceptionIntakePhoto> findByReceptionIdOrderByCreatedAtAscIdAsc(UUID receptionId);

    long countByReceptionId(UUID receptionId);
}
