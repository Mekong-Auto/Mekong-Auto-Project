package com.mekong.workshop.service;

import com.mekong.workshop.entity.ReceptionIntakePhoto;
import com.mekong.workshop.repository.ReceptionIntakePhotoRepository;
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
public class ReceptionIntakePhotoService {
    private static final Logger LOGGER = LoggerFactory.getLogger(ReceptionIntakePhotoService.class);
    private static final int MAX_PHOTOS_PER_RECEPTION = 10;

    private final ReceptionService receptionService;
    private final ReceptionIntakePhotoRepository photoRepository;
    private final MinioStorageService storageService;

    public ReceptionIntakePhotoService(ReceptionService receptionService,
                                       ReceptionIntakePhotoRepository photoRepository,
                                       MinioStorageService storageService) {
        this.receptionService = receptionService;
        this.photoRepository = photoRepository;
        this.storageService = storageService;
    }

    @Transactional
    public List<ReceptionIntakePhoto> upload(UUID receptionId, List<MultipartFile> files) {
        receptionService.findReceptionForPhotoUpdate(receptionId);
        if (files == null || files.isEmpty()) {
            throw new IllegalArgumentException("At least one image is required");
        }
        if (photoRepository.countByReceptionId(receptionId) + files.size() > MAX_PHOTOS_PER_RECEPTION) {
            throw new IllegalArgumentException("At most ten intake photos are allowed per reception");
        }

        List<String> uploadedKeys = new ArrayList<>();
        boolean synchronizationActive = TransactionSynchronizationManager.isSynchronizationActive();
        if (synchronizationActive) {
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
            List<ReceptionIntakePhoto> photos = new ArrayList<>();
            for (MultipartFile file : files) {
                MinioStorageService.StoredPhoto stored = storageService.uploadReception(receptionId, file);
                uploadedKeys.add(stored.objectKey());
                photos.add(new ReceptionIntakePhoto(
                        receptionId, stored.objectKey(), stored.photoUrl(), stored.contentType()));
            }
            photoRepository.saveAll(photos);
            photoRepository.flush();
            return photos;
        } catch (RuntimeException exception) {
            if (!synchronizationActive) {
                cleanupUploadedObjects(uploadedKeys, exception);
            }
            throw exception;
        }
    }

    @Transactional(readOnly = true)
    public List<ReceptionIntakePhoto> list(UUID receptionId, org.springframework.security.core.Authentication auth) {
        receptionService.get(receptionId, auth);
        return photoRepository.findByReceptionIdOrderByCreatedAtAscIdAsc(receptionId);
    }

    private void cleanupUploadedObjects(List<String> objectKeys, RuntimeException originalException) {
        for (String objectKey : objectKeys) {
            try {
                storageService.delete(objectKey);
            } catch (RuntimeException cleanupException) {
                if (originalException != null) {
                    originalException.addSuppressed(cleanupException);
                } else {
                    LOGGER.error("Could not remove Reception photo {} after database rollback",
                            objectKey, cleanupException);
                }
            }
        }
    }
}
