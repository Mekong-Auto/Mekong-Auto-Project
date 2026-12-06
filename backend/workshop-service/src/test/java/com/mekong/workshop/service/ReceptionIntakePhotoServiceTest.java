package com.mekong.workshop.service;

import com.mekong.workshop.entity.Reception;
import com.mekong.workshop.repository.ReceptionIntakePhotoRepository;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ReceptionIntakePhotoServiceTest {

    @Test
    void deletesUploadedObjectsWhenPhotoMetadataCannotBePersisted() {
        ReceptionService receptions = mock(ReceptionService.class);
        ReceptionIntakePhotoRepository photos = mock(ReceptionIntakePhotoRepository.class);
        MinioStorageService storage = mock(MinioStorageService.class);
        ReceptionIntakePhotoService service = new ReceptionIntakePhotoService(receptions, photos, storage);
        UUID receptionId = UUID.randomUUID();
        String objectKey = "receptions/" + receptionId + "/intake/photo.png";
        when(receptions.findReceptionForPhotoUpdate(receptionId)).thenReturn(new Reception());
        when(storage.uploadReception(eq(receptionId), any())).thenReturn(
                new MinioStorageService.StoredPhoto(objectKey, "http://localhost/photo.png", "image/png"));
        when(photos.saveAll(anyList())).thenThrow(new IllegalStateException("database unavailable"));

        assertThrows(IllegalStateException.class,
                () -> service.upload(receptionId, List.of(image())));

        verify(storage).delete(objectKey);
    }

    @Test
    void rejectsMoreThanTenPhotosBeforeUploading() {
        ReceptionService receptions = mock(ReceptionService.class);
        ReceptionIntakePhotoRepository photos = mock(ReceptionIntakePhotoRepository.class);
        MinioStorageService storage = mock(MinioStorageService.class);
        ReceptionIntakePhotoService service = new ReceptionIntakePhotoService(receptions, photos, storage);
        UUID receptionId = UUID.randomUUID();
        when(receptions.findReceptionForPhotoUpdate(receptionId)).thenReturn(new Reception());
        when(photos.countByReceptionId(receptionId)).thenReturn(0L);

        assertThrows(IllegalArgumentException.class,
                () -> service.upload(receptionId, List.of(
                        image(), image(), image(), image(), image(), image(),
                        image(), image(), image(), image(), image())));

        verify(storage, never()).uploadReception(eq(receptionId), any());
    }

    private MockMultipartFile image() {
        return new MockMultipartFile("files", "photo.png", "image/png", new byte[] {1});
    }
}
