package com.mekong.workshop.service;

import com.mekong.workshop.entity.JobCard;
import com.mekong.workshop.entity.JobCardIntakePhoto;
import com.mekong.workshop.exception.BusinessException;
import com.mekong.workshop.repository.JobCardIntakePhotoRepository;
import com.mekong.workshop.repository.JobCardRepository;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockMultipartFile;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class JobCardIntakePhotoServiceTest {

    @Test
    void deletesUploadedObjectsWhenPhotoMetadataCannotBePersisted() {
        JobCardRepository jobCards = mock(JobCardRepository.class);
        JobCardIntakePhotoRepository photos = mock(JobCardIntakePhotoRepository.class);
        MinioStorageService storage = mock(MinioStorageService.class);
        JobCardIntakePhotoService service = new JobCardIntakePhotoService(jobCards, photos, storage);
        UUID jobCardId = UUID.randomUUID();
        String objectKey = "job-cards/" + jobCardId + "/intake/photo.png";
        when(jobCards.existsById(jobCardId)).thenReturn(true);
        when(storage.upload(eq(jobCardId), any())).thenReturn(
                new MinioStorageService.StoredPhoto(objectKey, "http://localhost/photo.png", "image/png"));
        when(photos.saveAll(anyList())).thenThrow(new IllegalStateException("database unavailable"));

        assertThrows(IllegalStateException.class, () -> service.upload(jobCardId, List.of(image())));

        verify(storage).delete(objectKey);
    }

    @Test
    void rejectsMoreThanTenFilesBeforeUploading() {
        JobCardRepository jobCards = mock(JobCardRepository.class);
        JobCardIntakePhotoRepository photos = mock(JobCardIntakePhotoRepository.class);
        MinioStorageService storage = mock(MinioStorageService.class);
        JobCardIntakePhotoService service = new JobCardIntakePhotoService(jobCards, photos, storage);
        UUID jobCardId = UUID.randomUUID();
        when(jobCards.existsById(jobCardId)).thenReturn(true);

        assertThrows(IllegalArgumentException.class,
                () -> service.upload(jobCardId, List.of(
                        image(), image(), image(), image(), image(), image(),
                        image(), image(), image(), image(), image())));

        verify(storage, never()).upload(eq(jobCardId), any());
    }

    @Test
    void listEnforcesCustomerOwnershipAndAllowsOwnerOrStaff() {
        JobCardRepository jobCards = mock(JobCardRepository.class);
        JobCardIntakePhotoRepository photos = mock(JobCardIntakePhotoRepository.class);
        MinioStorageService storage = mock(MinioStorageService.class);
        JobCardIntakePhotoService service = new JobCardIntakePhotoService(jobCards, photos, storage);

        UUID jobCardId = UUID.randomUUID();
        UUID ownerId = UUID.randomUUID();
        UUID otherCustomerId = UUID.randomUUID();
        JobCard card = new JobCard();
        card.setId(jobCardId);
        card.setCustomerId(ownerId);
        JobCardIntakePhoto photo = new JobCardIntakePhoto(jobCardId, "k", "http://img/1.png", "image/png");

        when(jobCards.findById(jobCardId)).thenReturn(Optional.of(card));
        when(photos.findByJobCardIdOrderByCreatedAtAsc(jobCardId)).thenReturn(List.of(photo));

        BusinessException forbidden = assertThrows(BusinessException.class,
                () -> service.list(jobCardId, otherCustomerId));
        assertEquals(HttpStatus.FORBIDDEN, forbidden.getStatus());
        assertEquals("FORBIDDEN", forbidden.getCode());
        verify(photos, never()).findByJobCardIdOrderByCreatedAtAsc(jobCardId);

        assertEquals(1, service.list(jobCardId, ownerId).size());
        assertEquals(1, service.list(jobCardId, null).size());
    }

    private MockMultipartFile image() {
        return new MockMultipartFile("files", "photo.png", "image/png", new byte[] {1});
    }
}
