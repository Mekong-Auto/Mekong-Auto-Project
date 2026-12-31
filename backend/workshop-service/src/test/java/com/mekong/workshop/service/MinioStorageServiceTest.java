package com.mekong.workshop.service;

import io.minio.MinioClient;
import io.minio.BucketExistsArgs;
import io.minio.PutObjectArgs;
import io.minio.RemoveObjectArgs;
import io.minio.SetBucketPolicyArgs;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

import java.util.UUID;
import java.util.Base64;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

class MinioStorageServiceTest {

    @Test
    void uploadsSupportedImageWithStablePublicUrlShape() throws Exception {
        MinioClient client = mock(MinioClient.class);
        MinioStorageService service = new MinioStorageService(client, "mekong-workshop", "http://localhost:9000");
        UUID jobCardId = UUID.randomUUID();
        MockMultipartFile file = new MockMultipartFile("files", "vehicle.png", "image/png",
                validPng());

        MinioStorageService.StoredPhoto stored = service.upload(jobCardId, file);

        assertEquals("image/png", stored.contentType());
        assertEquals("http://localhost:9000/mekong-workshop/" + stored.objectKey(), stored.photoUrl());
        assertEquals("job-cards/" + jobCardId + "/intake/" + stored.objectKey().substring(
                ("job-cards/" + jobCardId + "/intake/").length()), stored.objectKey());
        verify(client).putObject(any(PutObjectArgs.class));
    }

    @Test
    void uploadsWebpImageWhenDeclaredTypeMatchesRiffSignature() throws Exception {
        MinioClient client = mock(MinioClient.class);
        MinioStorageService service = new MinioStorageService(client, "mekong-workshop", "http://localhost:9000");
        MockMultipartFile file = new MockMultipartFile(
                "files", "vehicle.webp", "image/webp", validWebp());

        MinioStorageService.StoredPhoto stored = service.uploadReception(UUID.randomUUID(), file);

        assertEquals("image/webp", stored.contentType());
        org.junit.jupiter.api.Assertions.assertTrue(stored.objectKey().endsWith(".webp"));
        verify(client).putObject(any(PutObjectArgs.class));
    }

    @Test
    void rejectsNonImageFilesBeforeCallingStorage() {
        MinioClient client = mock(MinioClient.class);
        MinioStorageService service = new MinioStorageService(client, "mekong-workshop", "http://localhost:9000");

        assertThrows(IllegalArgumentException.class, () -> service.upload(
                UUID.randomUUID(), new MockMultipartFile("files", "document.pdf", "application/pdf", new byte[] {1})));
    }

    @Test
    void appliesPublicReadPolicyEvenWhenBucketAlreadyExists() throws Exception {
        MinioClient client = mock(MinioClient.class);
        org.mockito.Mockito.when(client.bucketExists(any(BucketExistsArgs.class))).thenReturn(true);
        MinioStorageService service = new MinioStorageService(
                client, "mekong-workshop", "http://192.168.1.15:9000");
        MockMultipartFile file = new MockMultipartFile("files", "vehicle.png", "image/png", validPng());

        MinioStorageService.StoredPhoto stored = service.upload(UUID.randomUUID(), file);

        org.junit.jupiter.api.Assertions.assertTrue(stored.photoUrl().startsWith("http://192.168.1.15:9000/"));
        verify(client).setBucketPolicy(any(SetBucketPolicyArgs.class));
        verify(client, org.mockito.Mockito.never()).makeBucket(any());
    }

    @Test
    void rejectsSpoofedImageTypeAndOversizedImageBeforeStorageAccess() {
        MinioClient client = mock(MinioClient.class);
        MinioStorageService service = new MinioStorageService(client, "mekong-workshop", "http://localhost:9000");
        MockMultipartFile spoofed = new MockMultipartFile(
                "files", "fake.png", "image/png", "not a png".getBytes(java.nio.charset.StandardCharsets.UTF_8));
        MockMultipartFile oversized = new MockMultipartFile(
                "files", "large.png", "image/png",
                new byte[(int) MinioStorageService.MAX_IMAGE_SIZE_BYTES + 1]);

        assertThrows(IllegalArgumentException.class, () -> service.upload(UUID.randomUUID(), spoofed));
        assertThrows(IllegalArgumentException.class, () -> service.upload(UUID.randomUUID(), oversized));
        org.mockito.Mockito.verifyNoInteractions(client);
    }

    @Test
    void normalizesObjectUrlFromTheConfiguredPublicOrigin() {
        MinioStorageService service = new MinioStorageService(
                mock(MinioClient.class), "mekong-workshop", "http://192.168.1.15:9000///");

        assertEquals("http://192.168.1.15:9000/mekong-workshop/job-cards/demo/intake/photo.png",
                service.publicUrlForObject("/job-cards/demo/intake/photo.png"));
    }

    @Test
    void deletesAnUploadedObjectByItsKey() throws Exception {
        MinioClient client = mock(MinioClient.class);
        MinioStorageService service = new MinioStorageService(client, "mekong-workshop", "http://localhost:9000");

        service.delete("job-cards/demo/intake/photo.png");

        verify(client).removeObject(any(RemoveObjectArgs.class));
    }

    @Test
    void mapsMinioRuntimeFailuresToServiceUnavailableBusinessException() throws Exception {
        MinioClient client = mock(MinioClient.class);
        org.mockito.Mockito.when(client.bucketExists(any(BucketExistsArgs.class)))
                .thenThrow(new RuntimeException("MinIO down"));
        org.mockito.Mockito.doThrow(new RuntimeException("MinIO delete failed"))
                .when(client).removeObject(any(RemoveObjectArgs.class));
        MinioStorageService service = new MinioStorageService(client, "mekong-workshop", "http://localhost:9000");

        var uploadEx = assertThrows(com.mekong.workshop.exception.BusinessException.class,
                () -> service.upload(UUID.randomUUID(),
                        new MockMultipartFile("files", "vehicle.png", "image/png", validPng())));
        assertEquals(org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE, uploadEx.getStatus());
        assertEquals("STORAGE_UNAVAILABLE", uploadEx.getCode());

        var deleteEx = assertThrows(com.mekong.workshop.exception.BusinessException.class,
                () -> service.delete("job-cards/demo/intake/photo.png"));
        assertEquals(org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE, deleteEx.getStatus());
        assertEquals("STORAGE_UNAVAILABLE", deleteEx.getCode());
    }

    private byte[] validPng() {
        return Base64.getDecoder().decode(
                "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC");
    }

    private byte[] validWebp() {
        return new byte[] {
                'R', 'I', 'F', 'F', 12, 0, 0, 0, 'W', 'E', 'B', 'P',
                'V', 'P', '8', ' ', 0, 0, 0, 0
        };
    }
}
