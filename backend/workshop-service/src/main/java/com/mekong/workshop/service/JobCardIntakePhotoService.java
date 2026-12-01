package com.mekong.workshop.service;

import com.mekong.workshop.entity.JobCardIntakePhoto;
import com.mekong.workshop.repository.JobCardIntakePhotoRepository;
import com.mekong.workshop.repository.JobCardRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Service
public class JobCardIntakePhotoService {

    private static final Logger LOGGER = LoggerFactory.getLogger(JobCardIntakePhotoService.class);
    private static final int MAX_FILES_PER_REQUEST = 5;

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

    @Transactional
    public List<JobCardIntakePhoto> upload(UUID jobCardId, List<MultipartFile> files) {
        if (!jobCardRepository.existsById(jobCardId)) {
            throw new IllegalArgumentException("Job Card not found: " + jobCardId);
        }
        if (files == null || files.isEmpty()) {
            throw new IllegalArgumentException("At least one image is required");
        }
        if (files.size() > MAX_FILES_PER_REQUEST) {
            throw new IllegalArgumentException("At most five intake photos can be uploaded at once");
        }

        List<String> uploadedKeys = new ArrayList<>();
        boolean transactionSynchronizationActive = TransactionSynchronizationManager.isSynchronizationActive();
        if (transactionSynchronizationActive) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCompletion(int status) {
                    if (status == STATUS_ROLLED_BACK) {
                        cleanupUploadedObjects(uploadedKeys, null);
                    }
                }
            });
        }
        try {
            List<JobCardIntakePhoto> photos = new ArrayList<>();
            for (MultipartFile file : files) {
                    MinioStorageService.StoredPhoto stored = storageService.upload(jobCardId, file);
                    uploadedKeys.add(stored.objectKey());
                    photos.add(new JobCardIntakePhoto(
                            jobCardId, stored.objectKey(), stored.photoUrl(), stored.contentType()));
            }
            photoRepository.saveAll(photos);
            photoRepository.flush();
            return photos;
        } catch (RuntimeException exception) {
            if (!transactionSynchronizationActive) {
                cleanupUploadedObjects(uploadedKeys, exception);
            }
            throw exception;
        }
    }

    private void cleanupUploadedObjects(List<String> objectKeys, RuntimeException originalException) {
        for (String objectKey : objectKeys) {
            try {
                storageService.delete(objectKey);
            } catch (RuntimeException cleanupException) {
                if (originalException != null) {
                    originalException.addSuppressed(cleanupException);
                } else {
                    LOGGER.error("Could not remove intake photo {} after database rollback", objectKey,
                            cleanupException);
                }
            }
        }
    }
}
