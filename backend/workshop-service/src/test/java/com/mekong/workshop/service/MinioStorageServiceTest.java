package com.mekong.workshop.service;

import io.minio.MinioClient;
import io.minio.PutObjectArgs;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

import java.util.UUID;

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
                new byte[] {1, 2, 3});

        MinioStorageService.StoredPhoto stored = service.upload(jobCardId, file);

        assertEquals("image/png", stored.contentType());
        assertEquals("http://localhost:9000/mekong-workshop/" + stored.objectKey(), stored.photoUrl());
        assertEquals("job-cards/" + jobCardId + "/intake/" + stored.objectKey().substring(
                ("job-cards/" + jobCardId + "/intake/").length()), stored.objectKey());
        verify(client).putObject(any(PutObjectArgs.class));
    }

    @Test
    void rejectsNonImageFilesBeforeCallingStorage() {
        MinioClient client = mock(MinioClient.class);
        MinioStorageService service = new MinioStorageService(client, "mekong-workshop", "http://localhost:9000");

        assertThrows(IllegalArgumentException.class, () -> service.upload(
                UUID.randomUUID(), new MockMultipartFile("files", "document.pdf", "application/pdf", new byte[] {1})));
    }
}
