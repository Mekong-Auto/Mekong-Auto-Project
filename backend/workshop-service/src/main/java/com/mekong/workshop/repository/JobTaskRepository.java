package com.mekong.workshop.repository;

import com.mekong.workshop.entity.JobTask;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface JobTaskRepository extends JpaRepository<JobTask, UUID> {

    List<JobTask> findByJobCardId(UUID jobCardId);
}
