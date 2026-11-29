package com.mekong.sales.client;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

import com.mekong.sales.client.LicenseImageStorage.StorageNotFoundException;
import com.mekong.sales.client.LicenseImageStorage.StorageUnavailableException;
import com.mekong.sales.client.LicenseImageStorage.StoredImageContent;
import com.mekong.sales.client.LicenseImageStorage.StoredImageMetadata;
import com.mekong.sales.config.LicenseImageStorageProperties;
import io.minio.GetObjectArgs;
import io.minio.GetObjectResponse;
import io.minio.MinioClient;
import io.minio.PutObjectArgs;
import io.minio.StatObjectArgs;
import io.minio.StatObjectResponse;
import io.minio.errors.ErrorResponseException;
import io.minio.messages.ErrorResponse;
import java.io.IOException;
import java.net.SocketTimeoutException;
import java.util.Map;
import java.util.UUID;
import okhttp3.Headers;
import okhttp3.MediaType;
import okhttp3.Protocol;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.ResponseBody;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class MinioLicenseImageStorageTest {

    private static final String BUCKET = "mekong-sales-private";
    private static final UUID LEAD_ID = UUID.fromString("11111111-2222-3333-4444-555555555555");
    private static final UUID IMAGE_ID = UUID.fromString("aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee");

    private MinioClient minioClient;
    private MinioLicenseImageStorage storage;

    @BeforeEach
    void setUp() {
        minioClient = mock(MinioClient.class);
        LicenseImageStorageProperties properties = new LicenseImageStorageProperties(
                "http://minio.internal:9000",
                BUCKET,
                "sales-service-key",
                "sales-service-secret",
                "https://sales.mekongauto.example",
                5L * 1024 * 1024,
                8000,
                8000,
                25_000_000L,
                3000L,
                5000L);
        storage = new MinioLicenseImageStorage(minioClient, properties);
    }

    @Test
    void storeWritesToPrivateBucketWithUuidKeyAndDoesNotTouchBucketPolicyOrCreation() throws Exception {
        byte[] payload = new byte[] {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 0x01};

        StoredImageMetadata result = storage.store(LEAD_ID, IMAGE_ID, "IMAGE/JPEG", payload);

        ArgumentCaptor<PutObjectArgs> captor = ArgumentCaptor.forClass(PutObjectArgs.class);
        verify(minioClient).putObject(captor.capture());
        verifyNoMoreInteractions(minioClient);

        PutObjectArgs args = captor.getValue();
        assertThat(args.bucket()).isEqualTo(BUCKET);
        assertThat(args.object()).isEqualTo("sales/license-images/" + LEAD_ID + "/" + IMAGE_ID);
        assertThat(args.contentType()).isEqualTo("image/jpeg");
        assertThat(args.userMetadata().entries())
                .anyMatch(e -> e.getKey().equalsIgnoreCase("X-Amz-Meta-lead-id") && e.getValue().equals(LEAD_ID.toString()))
                .anyMatch(e -> e.getKey().equalsIgnoreCase("X-Amz-Meta-image-id") && e.getValue().equals(IMAGE_ID.toString()));

        assertThat(result.leadId()).isEqualTo(LEAD_ID);
        assertThat(result.imageId()).isEqualTo(IMAGE_ID);
        assertThat(result.contentType()).isEqualTo("image/jpeg");
        assertThat(result.sizeBytes()).isEqualTo(payload.length);
    }

    @Test
    void storeRejectsUnsupportedTypeAndOversizedPayloadWithoutCallingMinio() {
        assertThatThrownBy(() -> storage.store(LEAD_ID, IMAGE_ID, "image/webp", new byte[] {1, 2, 3}))
                .isInstanceOf(IllegalArgumentException.class);

        byte[] tooLarge = new byte[(5 * 1024 * 1024) + 1];
        assertThatThrownBy(() -> storage.store(LEAD_ID, IMAGE_ID, "image/png", tooLarge))
                .isInstanceOf(IllegalArgumentException.class);

        verifyNoMoreInteractions(minioClient);
    }

    @Test
    void statMapsNotFoundAndUnavailableDistinctly() throws Exception {
        ErrorResponseException notFound = mockErrorResponse("NoSuchKey", 404);
        when(minioClient.statObject(any(StatObjectArgs.class))).thenThrow(notFound);

        assertThatThrownBy(() -> storage.stat(LEAD_ID, IMAGE_ID))
                .isInstanceOf(StorageNotFoundException.class);

        when(minioClient.statObject(any(StatObjectArgs.class)))
                .thenThrow(new SocketTimeoutException("read timed out"));

        assertThatThrownBy(() -> storage.stat(LEAD_ID, IMAGE_ID))
                .isInstanceOf(StorageUnavailableException.class);
    }

    @Test
    void statRejectsCorruptOrMissingOrMismatchedMetadata() throws Exception {
        StatObjectResponse badType = mockStat("application/pdf", 128L, Map.of(
                "lead-id", LEAD_ID.toString(),
                "image-id", IMAGE_ID.toString()));
        when(minioClient.statObject(any(StatObjectArgs.class))).thenReturn(badType);
        assertThatThrownBy(() -> storage.stat(LEAD_ID, IMAGE_ID))
                .isInstanceOf(StorageUnavailableException.class);

        for (Map<String, String> invalidMeta : new java.util.ArrayList<Map<String, String>>() {{
            add(null);
            add(Map.of());
            add(Map.of("image-id", IMAGE_ID.toString()));
            add(Map.of("lead-id", LEAD_ID.toString()));
            add(Map.of("lead-id", "   ", "image-id", IMAGE_ID.toString()));
            add(Map.of("lead-id", LEAD_ID.toString(), "image-id", ""));
            add(Map.of("lead-id", "not-a-uuid", "image-id", IMAGE_ID.toString()));
            add(Map.of("lead-id", LEAD_ID.toString(), "image-id", "bad-uuid"));
            add(Map.of("lead-id", UUID.randomUUID().toString(), "image-id", IMAGE_ID.toString()));
            add(Map.of("lead-id", LEAD_ID.toString(), "image-id", UUID.randomUUID().toString()));
        }}) {
            StatObjectResponse invalidStat = mockStat("image/png", 128L, invalidMeta);
            when(minioClient.statObject(any(StatObjectArgs.class))).thenReturn(invalidStat);

            assertThatThrownBy(() -> storage.stat(LEAD_ID, IMAGE_ID))
                    .isInstanceOf(StorageUnavailableException.class)
                    .hasMessage("License image ownership metadata is invalid");
        }
    }

    @Test
    void statSucceedsWhenOwnershipMetadataMatches() throws Exception {
        StatObjectResponse valid = mockStat("image/jpeg", 256L, Map.of(
                "lead-id", LEAD_ID.toString(),
                "image-id", IMAGE_ID.toString()));
        when(minioClient.statObject(any(StatObjectArgs.class))).thenReturn(valid);

        StoredImageMetadata metadata = storage.stat(LEAD_ID, IMAGE_ID);
        assertThat(metadata.leadId()).isEqualTo(LEAD_ID);
        assertThat(metadata.imageId()).isEqualTo(IMAGE_ID);
        assertThat(metadata.contentType()).isEqualTo("image/jpeg");
        assertThat(metadata.sizeBytes()).isEqualTo(256L);
    }

    @Test
    void openReadDoesNotCallGetObjectWhenStatFails() throws Exception {
        StatObjectResponse missingMeta = mockStat("image/png", 128L, Map.of());
        when(minioClient.statObject(any(StatObjectArgs.class))).thenReturn(missingMeta);

        assertThatThrownBy(() -> storage.openRead(LEAD_ID, IMAGE_ID))
                .isInstanceOf(StorageUnavailableException.class);

        verify(minioClient).statObject(any(StatObjectArgs.class));
        verify(minioClient, never()).getObject(any(GetObjectArgs.class));
        verifyNoMoreInteractions(minioClient);
    }

    @Test
    void openReadClosesUnderlyingStreamIdempotently() throws Exception {
        StatObjectResponse stat = mockStat("image/png", 4L, Map.of(
                "lead-id", LEAD_ID.toString(),
                "image-id", IMAGE_ID.toString()));
        when(minioClient.statObject(any(StatObjectArgs.class))).thenReturn(stat);

        GetObjectResponse getObjectResponse = mock(GetObjectResponse.class);
        when(minioClient.getObject(any(GetObjectArgs.class))).thenReturn(getObjectResponse);

        StoredImageContent content = storage.openRead(LEAD_ID, IMAGE_ID);
        assertThat(content.metadata().contentType()).isEqualTo("image/png");
        assertThat(content.metadata().sizeBytes()).isEqualTo(4L);
        assertThat(content.stream()).isSameAs(getObjectResponse);

        content.close();
        content.close();

        verify(getObjectResponse, times(1)).close();
        verify(minioClient).statObject(any(StatObjectArgs.class));
        verify(minioClient).getObject(any(GetObjectArgs.class));
        verifyNoMoreInteractions(minioClient);
    }

    @Test
    void openReadClosesQuietlyEvenIfStreamCloseThrows() throws Exception {
        StatObjectResponse stat = mockStat("image/jpeg", 10L, Map.of(
                "lead-id", LEAD_ID.toString(),
                "image-id", IMAGE_ID.toString()));
        when(minioClient.statObject(any(StatObjectArgs.class))).thenReturn(stat);

        GetObjectResponse getObjectResponse = mock(GetObjectResponse.class);
        doThrow(new IOException("client disconnected")).when(getObjectResponse).close();
        when(minioClient.getObject(any(GetObjectArgs.class))).thenReturn(getObjectResponse);

        StoredImageContent content = storage.openRead(LEAD_ID, IMAGE_ID);
        content.close();

        verify(getObjectResponse, times(1)).close();
    }

    private static StatObjectResponse mockStat(String contentType, long size, Map<String, String> userMetadata) {
        StatObjectResponse stat = mock(StatObjectResponse.class);
        when(stat.contentType()).thenReturn(contentType);
        when(stat.size()).thenReturn(size);
        when(stat.userMetadata()).thenReturn(userMetadata);
        return stat;
    }

    private static ErrorResponseException mockErrorResponse(String code, int httpStatus) {
        ErrorResponse errorResponse = mock(ErrorResponse.class);
        when(errorResponse.code()).thenReturn(code);
        Response response = new Response.Builder()
                .request(new Request.Builder().url("http://minio.internal:9000/test").build())
                .protocol(Protocol.HTTP_1_1)
                .code(httpStatus)
                .message("error")
                .headers(Headers.of())
                .body(ResponseBody.create("", MediaType.get("application/xml")))
                .build();
        return new ErrorResponseException(errorResponse, response, null);
    }
}
