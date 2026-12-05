package com.mekong.sales;

import com.mekong.sales.client.LicenseImageStorage;
import com.mekong.sales.client.LicenseImageStorage.StorageNotFoundException;
import com.mekong.sales.client.LicenseImageStorage.StorageUnavailableException;
import com.mekong.sales.client.LicenseImageStorage.StoredImageMetadata;
import com.mekong.sales.entity.Lead;
import com.mekong.sales.entity.LeadStatus;
import com.mekong.sales.exception.LeadNotFoundException;
import com.mekong.sales.exception.TestDriveException;
import com.mekong.sales.repository.LeadRepository;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.security.CurrentActorProvider;
import com.mekong.sales.service.LicenseImageValidationPolicy;
import com.mekong.sales.service.TestDriveLicenseImageService;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.util.ReflectionTestUtils;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class TestDriveLicenseImageServiceTest {
    private static final UUID STAFF_1 = UUID.fromString("11111111-1111-4111-8111-111111111104");
    private static final UUID STAFF_2 = UUID.fromString("11111111-1111-4111-8111-111111111105");
    private static final UUID MANAGER = UUID.fromString("11111111-1111-4111-8111-111111111103");
    private static final UUID GM = UUID.fromString("11111111-1111-4111-8111-111111111102");
    private static final UUID LEAD_ID = UUID.randomUUID();
    private static final UUID OTHER_LEAD_ID = UUID.randomUUID();

    private LeadRepository leads;
    private CurrentActorProvider actors;
    private LicenseImageStorage storage;
    private ObjectProvider<LicenseImageStorage> storageProvider;
    private TestDriveLicenseImageService service;
    private Lead lead;
    private byte[] validPng;

    @SuppressWarnings("unchecked")
    @BeforeEach
    void setup() throws Exception {
        leads = mock(LeadRepository.class);
        actors = mock(CurrentActorProvider.class);
        storage = mock(LicenseImageStorage.class);
        storageProvider = mock(ObjectProvider.class);
        when(storageProvider.getIfAvailable()).thenReturn(storage);

        service = new TestDriveLicenseImageService(
                leads,
                actors,
                storageProvider,
                new LicenseImageValidationPolicy(5 * 1024 * 1024, 8000, 8000, 25_000_000),
                "https://api.mekongauto.example");

        lead = new Lead();
        ReflectionTestUtils.setField(lead, "leadId", LEAD_ID);
        lead.setCustomerId(UUID.randomUUID());
        lead.setAssignedSalesStaffId(STAFF_1);
        lead.setStatus(LeadStatus.CONTACTED);

        BufferedImage img = new BufferedImage(16, 16, BufferedImage.TYPE_INT_RGB);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(img, "png", out);
        validPng = out.toByteArray();

        when(actors.current()).thenReturn(new CurrentActor(STAFF_1, Set.of("CAR_SALES_STAFF")));
        when(leads.findByLeadIdAndAssignedSalesStaffId(LEAD_ID, STAFF_1)).thenReturn(Optional.of(lead));
        when(leads.findById(LEAD_ID)).thenReturn(Optional.of(lead));
    }

    @Test
    void uploadsValidImageAndReturnsCanonicalHttpsUrl() {
        when(storage.store(eq(LEAD_ID), any(UUID.class), eq("image/png"), any()))
                .thenAnswer(inv -> new StoredImageMetadata(LEAD_ID, inv.getArgument(1), "image/png", validPng.length));

        var file = new MockMultipartFile("file", "license.png", "image/png", validPng);
        var res = service.upload(LEAD_ID, file);

        assertNotNull(res.imageId());
        assertEquals("https://api.mekongauto.example/api/v1/sales/test-drives/license-images/"
                + LEAD_ID + "/" + res.imageId(), res.licenseImageUrl());
        assertEquals("image/png", res.contentType());
        assertEquals(validPng.length, res.sizeBytes());
    }

    @Test
    void enforcesOwnershipAndLeadEligibilityOnUpload() {
        when(actors.current()).thenReturn(new CurrentActor(STAFF_2, Set.of("CAR_SALES_STAFF")));
        when(leads.findByLeadIdAndAssignedSalesStaffId(LEAD_ID, STAFF_2)).thenReturn(Optional.empty());

        var file = new MockMultipartFile("file", "license.png", "image/png", validPng);
        assertThrows(LeadNotFoundException.class, () -> service.upload(LEAD_ID, file));

        when(actors.current()).thenReturn(new CurrentActor(STAFF_1, Set.of("CAR_SALES_STAFF")));
        lead.setStatus(LeadStatus.LOST);
        assertEquals(422, assertThrows(TestDriveException.class, () -> service.upload(LEAD_ID, file)).getStatus());

        lead.setStatus(LeadStatus.NEW);
        lead.setCustomerId(null);
        verifyNoInteractions(storage);
        when(storage.store(eq(LEAD_ID), any(UUID.class), eq("image/png"), any()))
                .thenAnswer(inv -> new StoredImageMetadata(LEAD_ID, inv.getArgument(1), "image/png", validPng.length));
        assertNotNull(service.upload(LEAD_ID, file).imageId());
    }

    @Test
    void requiresHttpsPublicOriginAndHandlesStorageFailure() {
        var httpService = new TestDriveLicenseImageService(
                leads, actors, storageProvider,
                new LicenseImageValidationPolicy(5 * 1024 * 1024, 8000, 8000, 25_000_000),
                "http://insecure.example");
        var file = new MockMultipartFile("file", "license.png", "image/png", validPng);
        assertEquals(503, assertThrows(TestDriveException.class, () -> httpService.upload(LEAD_ID, file)).getStatus());

        when(storage.store(any(), any(), any(), any())).thenThrow(new StorageUnavailableException("minio down"));
        var ex = assertThrows(TestDriveException.class, () -> service.upload(LEAD_ID, file));
        assertEquals(503, ex.getStatus());
        assertEquals("STORAGE_SERVICE_UNAVAILABLE", ex.getCode());
    }

    @Test
    void enforcesReadPermissionsAndMapsNotFound() {
        UUID imgId = UUID.randomUUID();
        when(actors.current()).thenReturn(new CurrentActor(STAFF_2, Set.of("CAR_SALES_STAFF")));
        when(leads.findByLeadIdAndAssignedSalesStaffId(LEAD_ID, STAFF_2)).thenReturn(Optional.empty());
        assertThrows(LeadNotFoundException.class, () -> service.openImage(LEAD_ID, imgId));

        when(actors.current()).thenReturn(new CurrentActor(GM, Set.of("GENERAL_MANAGER")));
        when(storage.openRead(LEAD_ID, imgId)).thenThrow(new StorageNotFoundException("missing"));
        assertEquals(404, assertThrows(TestDriveException.class, () -> service.openImage(LEAD_ID, imgId)).getStatus());

        when(actors.current()).thenReturn(new CurrentActor(MANAGER, Set.of("SALES_MANAGER")));
        assertEquals(404, assertThrows(TestDriveException.class, () -> service.openImage(LEAD_ID, imgId)).getStatus());

        when(actors.current()).thenReturn(new CurrentActor(UUID.randomUUID(), Set.of("FINANCE_CASHIER")));
        assertThrows(AccessDeniedException.class, () -> service.openImage(LEAD_ID, imgId));
    }

    @Test
    void verifiesManagedImageUrlCrossLeadOriginAndLegacyCompatibility() {
        UUID imgId = UUID.randomUUID();
        String validManagedUrl = "https://api.mekongauto.example/api/v1/sales/test-drives/license-images/"
                + LEAD_ID + "/" + imgId;

        when(storage.stat(LEAD_ID, imgId)).thenReturn(new StoredImageMetadata(LEAD_ID, imgId, "image/jpeg", 2048));
        assertDoesNotThrow(() -> service.verifyManagedImageIfApplicable(LEAD_ID, validManagedUrl));

        // Cross-lead reuse blocked
        var crossLead = assertThrows(TestDriveException.class,
                () -> service.verifyManagedImageIfApplicable(OTHER_LEAD_ID, validManagedUrl));
        assertEquals(422, crossLead.getStatus());
        assertEquals("TEST_DRIVE_LICENSE_IMAGE_LEAD_MISMATCH", crossLead.getCode());

        // Wrong origin blocked
        String wrongOrigin = "https://evil.example/api/v1/sales/test-drives/license-images/" + LEAD_ID + "/" + imgId;
        assertEquals(422, assertThrows(TestDriveException.class,
                () -> service.verifyManagedImageIfApplicable(LEAD_ID, wrongOrigin)).getStatus());

        // Legacy external URL remains compatible without touching storage
        verify(storage, times(1)).stat(LEAD_ID, imgId);
        assertDoesNotThrow(() -> service.verifyManagedImageIfApplicable(LEAD_ID, "https://cdn.example.com/dl.jpg"));
        verifyNoMoreInteractions(storage);
    }

    @Test
    void rejectsEncodedDotSegmentAndNonCanonicalManagedUrlsWith422() {
        UUID imgId = UUID.randomUUID();
        String[] nonCanonicalUrls = {
                "https://api.mekongauto.example/api/v1/sales/test-drives/license-%69mages/" + LEAD_ID + "/" + imgId,
                "https://api.mekongauto.example/api/v1/sales/test-drives/license-images%2F" + LEAD_ID + "%2F" + imgId,
                "https://api.mekongauto.example/api/v1/sales/test-drives/./license-images/" + LEAD_ID + "/" + imgId,
                "https://api.mekongauto.example/api/v1/sales/test-drives/foo/../license-images/" + LEAD_ID + "/" + imgId,
                "https://api.mekongauto.example/api/v1/sales/test-drives//license-images/" + LEAD_ID + "/" + imgId,
                "https://api.mekongauto.example/api/v1/sales/test-drives/LICENSE-IMAGES/" + LEAD_ID + "/" + imgId,
                "https://api.mekongauto.example/api/v1/sales/test-drives/license-images",
                "https://api.mekongauto.example/api/v1/sales/test-drives/license-images/" + LEAD_ID + "/" + imgId + "/",
                "http://api.mekongauto.example/api/v1/sales/test-drives/license-images/" + LEAD_ID + "/" + imgId,
                "https://api.mekongauto.example:8443/api/v1/sales/test-drives/license-images/" + LEAD_ID + "/" + imgId,
                "https://api.mekongauto.example/api/v1/sales/test-drives/license-images/" + LEAD_ID + "/" + imgId + "?v=1",
                "https://api.mekongauto.example/api/v1/sales/test-drives/license-images/" + LEAD_ID + "/" + imgId + "#frag"
        };
        for (String url : nonCanonicalUrls) {
            TestDriveException ex = assertThrows(TestDriveException.class,
                    () -> service.verifyManagedImageIfApplicable(LEAD_ID, url),
                    () -> "Expected 422 for " + url);
            assertEquals(422, ex.getStatus(), () -> "Expected 422 for " + url);
            assertEquals("TEST_DRIVE_LICENSE_IMAGE_INVALID", ex.getCode(), () -> "Expected code for " + url);
        }
        verifyNoInteractions(storage);
    }
}
