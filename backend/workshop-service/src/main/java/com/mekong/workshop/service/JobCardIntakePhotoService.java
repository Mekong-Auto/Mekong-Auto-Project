package com.mekong.workshop.service;

import com.mekong.workshop.entity.JobCardIntakePhoto;
import com.mekong.workshop.repository.JobCardIntakePhotoRepository;
import com.mekong.workshop.repository.JobCardRepository;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.UUID;

@Service
public class JobCardIntakePhotoService {

    private final JobCardRepository jobCardRepository;
    private final JobCardIntakePhotoRepository photoRepository;
    private final MinioStorageService storageService;

    public JobCardIntakePhotoService(JobCardRepository jobCardRepository,
                                     JobCardIntakePhotoRepository photoRepository,
                                     MinioStorageService storageService) {
        this.jobCardRepository = jobCardRepository;
        this.photoRepository = photoRepository;
        this.storageService = storageService;
    }

    public List<JobCardIntakePhoto> upload(UUID jobCardId, List<MultipartFile> files) {
        if (!jobCardRepository.existsById(jobCardId)) {
            throw new IllegalArgumentException("Job Card not found: " + jobCardId);
        }
        if (files == null || files.isEmpty()) {
            throw new IllegalArgumentException("At least one image is required");
        }
        return files.stream()
                .map(file -> {
                    MinioStorageService.StoredPhoto stored = storageService.upload(jobCardId, file);
                    return photoRepository.save(new JobCardIntakePhoto(
                            jobCardId, stored.objectKey(), stored.photoUrl(), stored.contentType()));
                })
                .toList();
    }
}
