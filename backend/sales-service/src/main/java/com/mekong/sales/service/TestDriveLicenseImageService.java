package com.mekong.sales.service;

import com.mekong.sales.client.LicenseImageStorage;
import com.mekong.sales.client.LicenseImageStorage.StorageNotFoundException;
import com.mekong.sales.client.LicenseImageStorage.StorageUnavailableException;
import com.mekong.sales.client.LicenseImageStorage.StoredImageContent;
import com.mekong.sales.client.LicenseImageStorage.StoredImageMetadata;
import com.mekong.sales.dto.response.LicenseImageUploadResponse;
import com.mekong.sales.entity.Lead;
import com.mekong.sales.entity.LeadStatus;
import com.mekong.sales.entity.TestDriveAppointment;
import com.mekong.sales.exception.LeadNotFoundException;
import com.mekong.sales.exception.TestDriveException;
import com.mekong.sales.repository.LeadRepository;
import com.mekong.sales.repository.TestDriveRepository;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.security.CurrentActorProvider;
import com.mekong.sales.service.LicenseImageValidationPolicy.ValidatedLicenseImage;
import java.io.ByteArrayOutputStream;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

@Service
public class TestDriveLicenseImageService {
    private static final String IMAGE_NAMESPACE = "/api/v1/sales/test-drives/license-images";
    private static final String IMAGE_PATH_PREFIX = IMAGE_NAMESPACE + "/";

    private final LeadRepository leads;
    private final TestDriveRepository appointments;
    private final CurrentActorProvider actors;
    private final ObjectProvider<LicenseImageStorage> storageProvider;
    private final LicenseImageValidationPolicy validationPolicy;
    private final String publicOrigin;

    public TestDriveLicenseImageService(
            LeadRepository leads,
            CurrentActorProvider actors,
            ObjectProvider<LicenseImageStorage> storageProvider,
            LicenseImageValidationPolicy validationPolicy,
            @Value("${sales.license-storage.public-origin:}") String publicOrigin) {
        this(leads, null, actors, storageProvider, validationPolicy, publicOrigin);
    }

    @org.springframework.beans.factory.annotation.Autowired
    public TestDriveLicenseImageService(
            LeadRepository leads,
            TestDriveRepository appointments,
            CurrentActorProvider actors,
            ObjectProvider<LicenseImageStorage> storageProvider,
            LicenseImageValidationPolicy validationPolicy,
            @Value("${sales.license-storage.public-origin:}") String publicOrigin) {
        this.leads = leads;
        this.appointments = appointments;
        this.actors = actors;
        this.storageProvider = storageProvider;
        this.validationPolicy = validationPolicy;
        this.publicOrigin = publicOrigin == null ? "" : publicOrigin.strip();
    }

    public LicenseImageUploadResponse upload(UUID leadId, MultipartFile file) {
        CurrentActor actor = actors.current();
        requireWriteRole(actor);
        String origin = requireHttpsPublicOrigin();

        Optional<Lead> leadOpt = isStaffOnly(actor)
                ? leads.findByLeadIdAndAssignedSalesStaffId(leadId, actor.userId())
                : leads.findById(leadId);
        Lead lead = leadOpt.orElseThrow(LeadNotFoundException::new);
        if (lead.getStatus() == LeadStatus.WON || lead.getStatus() == LeadStatus.LOST) {
            throw new TestDriveException(422, "LEAD_NOT_ELIGIBLE_FOR_TEST_DRIVE");
        }

        ValidatedLicenseImage validated = validationPolicy.validate(file);
        LicenseImageStorage storage = requireStorage();
        UUID imageId = UUID.randomUUID();

        StoredImageMetadata stored;
        try {
            stored = storage.store(leadId, imageId, validated.contentType(), validated.bytes());
        } catch (StorageUnavailableException ex) {
            throw storageUnavailable();
        }

        String url = origin + IMAGE_PATH_PREFIX + leadId + "/" + imageId;
        return new LicenseImageUploadResponse(stored.imageId(), url, stored.contentType(), stored.sizeBytes());
    }

    @Transactional(readOnly = true)
    public StoredImageContent openImage(UUID leadId, UUID imageId) {
        CurrentActor actor = actors.current();
        requireReadRole(actor);

        Optional<Lead> leadOpt = isStaffOnly(actor)
                ? leads.findByLeadIdAndAssignedSalesStaffId(leadId, actor.userId())
                : leads.findById(leadId);
        if (leadOpt.isEmpty()) {
            throw new LeadNotFoundException();
        }

        LicenseImageStorage storage = requireStorage();
        try {
            return storage.openRead(leadId, imageId);
        } catch (StorageNotFoundException ex) {
            throw new TestDriveException(404, "TEST_DRIVE_LICENSE_IMAGE_NOT_FOUND");
        } catch (StorageUnavailableException ex) {
            throw storageUnavailable();
        }
    }

    public StoredImageContent openAppointmentImage(UUID appointmentId) {
        CurrentActor actor = actors.current();
        requireReadRole(actor);
        if (appointments == null) {
            throw new TestDriveException(404, "TEST_DRIVE_NOT_FOUND");
        }

        Optional<TestDriveAppointment> apptOpt = isStaffOnly(actor)
                ? appointments.findByIdAndSalesStaffId(appointmentId, actor.userId())
                : appointments.findById(appointmentId);
        TestDriveAppointment appointment = apptOpt
                .orElseThrow(() -> new TestDriveException(404, "TEST_DRIVE_NOT_FOUND"));

        ManagedImageRef ref = parseAndValidateManagedUrl(
                appointment.getLeadId(), appointment.getLicenseImageUrl(), true);

        LicenseImageStorage storage = requireStorage();
        try {
            return storage.openRead(ref.leadId(), ref.imageId());
        } catch (StorageNotFoundException ex) {
            throw new TestDriveException(404, "TEST_DRIVE_LICENSE_IMAGE_NOT_FOUND");
        } catch (StorageUnavailableException ex) {
            throw storageUnavailable();
        }
    }

    public void verifyManagedImageIfApplicable(UUID leadId, String licenseImageUrl) {
        ManagedImageRef ref = parseAndValidateManagedUrl(leadId, licenseImageUrl, false);
        if (ref == null) {
            return;
        }

        LicenseImageStorage storage = requireStorage();
        StoredImageMetadata metadata;
        try {
            metadata = storage.stat(ref.leadId(), ref.imageId());
        } catch (StorageNotFoundException ex) {
            throw new TestDriveException(422, "TEST_DRIVE_LICENSE_IMAGE_NOT_FOUND");
        } catch (StorageUnavailableException ex) {
            throw storageUnavailable();
        }

        if (metadata == null
                || metadata.sizeBytes() <= 0
                || (!LicenseImageValidationPolicy.JPEG.equals(metadata.contentType())
                        && !LicenseImageValidationPolicy.PNG.equals(metadata.contentType()))) {
            throw new TestDriveException(422, "TEST_DRIVE_LICENSE_IMAGE_INVALID");
        }
    }

    private ManagedImageRef parseAndValidateManagedUrl(UUID leadId, String licenseImageUrl, boolean requireManaged) {
        if (licenseImageUrl == null || licenseImageUrl.isBlank()) {
            if (requireManaged) {
                throw new TestDriveException(422, "TEST_DRIVE_LICENSE_IMAGE_INVALID");
            }
            return null;
        }
        URI uri;
        try {
            uri = URI.create(licenseImageUrl);
        } catch (IllegalArgumentException ex) {
            if (requireManaged) {
                throw new TestDriveException(422, "TEST_DRIVE_LICENSE_IMAGE_INVALID");
            }
            return null;
        }

        String rawPath = uri.getRawPath();
        if (!isManagedNamespace(rawPath)) {
            if (requireManaged) {
                throw new TestDriveException(422, "TEST_DRIVE_LICENSE_IMAGE_EXTERNAL_URL_UNSUPPORTED");
            }
            return null;
        }

        String origin = requireHttpsPublicOrigin();
        URI expectedOrigin = URI.create(origin);
        if (!rawPath.startsWith(IMAGE_PATH_PREFIX)
                || !"https".equalsIgnoreCase(uri.getScheme())
                || uri.getUserInfo() != null
                || uri.getRawQuery() != null
                || uri.getRawFragment() != null
                || uri.getHost() == null
                || !uri.getHost().equalsIgnoreCase(expectedOrigin.getHost())
                || effectivePort(uri) != effectivePort(expectedOrigin)) {
            throw new TestDriveException(422, "TEST_DRIVE_LICENSE_IMAGE_INVALID");
        }

        String tail = rawPath.substring(IMAGE_PATH_PREFIX.length());
        String[] parts = tail.split("/", -1);
        if (parts.length != 2) {
            throw new TestDriveException(422, "TEST_DRIVE_LICENSE_IMAGE_INVALID");
        }

        UUID urlLeadId;
        UUID imageId;
        try {
            urlLeadId = CurrentActor.parseUserId(parts[0]);
            imageId = CurrentActor.parseUserId(parts[1]);
        } catch (IllegalArgumentException ex) {
            throw new TestDriveException(422, "TEST_DRIVE_LICENSE_IMAGE_INVALID");
        }

        if (!leadId.equals(urlLeadId)) {
            throw new TestDriveException(422, "TEST_DRIVE_LICENSE_IMAGE_LEAD_MISMATCH");
        }
        return new ManagedImageRef(urlLeadId, imageId);
    }

    private record ManagedImageRef(UUID leadId, UUID imageId) {
    }

    private LicenseImageStorage requireStorage() {
        LicenseImageStorage storage = storageProvider.getIfAvailable();
        if (storage == null) {
            throw storageUnavailable();
        }
        return storage;
    }

    private String requireHttpsPublicOrigin() {
        if (publicOrigin.isEmpty()) {
            throw storageUnavailable();
        }
        try {
            URI uri = URI.create(publicOrigin);
            if (!"https".equalsIgnoreCase(uri.getScheme())
                    || uri.getHost() == null
                    || uri.getUserInfo() != null
                    || uri.getRawQuery() != null
                    || uri.getRawFragment() != null
                    || (uri.getRawPath() != null && !uri.getRawPath().isEmpty() && !"/".equals(uri.getRawPath()))) {
                throw storageUnavailable();
            }
            return publicOrigin.endsWith("/") ? publicOrigin.substring(0, publicOrigin.length() - 1) : publicOrigin;
        } catch (IllegalArgumentException ex) {
            throw storageUnavailable();
        }
    }

    private static boolean isManagedNamespace(String rawPath) {
        if (rawPath == null || rawPath.isEmpty()) {
            return false;
        }
        String decodedOnce;
        try {
            decodedOnce = decodePercentOnce(rawPath);
        } catch (IllegalArgumentException ex) {
            return false;
        }
        String normalized = normalizePathSegments(decodedOnce).toLowerCase(Locale.ROOT);
        return normalized.equals(IMAGE_NAMESPACE) || normalized.startsWith(IMAGE_PATH_PREFIX);
    }

    private static String decodePercentOnce(String raw) {
        if (raw.indexOf('%') < 0) {
            return raw;
        }
        StringBuilder out = new StringBuilder(raw.length());
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        int i = 0;
        while (i < raw.length()) {
            char c = raw.charAt(i);
            if (c == '%') {
                if (i + 2 >= raw.length()) {
                    throw new IllegalArgumentException("Incomplete percent-encoding");
                }
                int hi = Character.digit(raw.charAt(i + 1), 16);
                int lo = Character.digit(raw.charAt(i + 2), 16);
                if (hi < 0 || lo < 0) {
                    throw new IllegalArgumentException("Invalid percent-encoding");
                }
                bytes.write((hi << 4) | lo);
                i += 3;
            } else {
                if (bytes.size() > 0) {
                    out.append(bytes.toString(StandardCharsets.UTF_8));
                    bytes.reset();
                }
                out.append(c);
                i++;
            }
        }
        if (bytes.size() > 0) {
            out.append(bytes.toString(StandardCharsets.UTF_8));
        }
        return out.toString();
    }

    private static String normalizePathSegments(String path) {
        Deque<String> stack = new ArrayDeque<>();
        for (String segment : path.split("/", -1)) {
            if (segment.isEmpty() || ".".equals(segment)) {
                continue;
            }
            if ("..".equals(segment)) {
                if (!stack.isEmpty()) {
                    stack.removeLast();
                }
            } else {
                stack.addLast(segment);
            }
        }
        return stack.isEmpty() ? "/" : "/" + String.join("/", stack);
    }

    private static int effectivePort(URI uri) {
        if (uri.getPort() != -1) {
            return uri.getPort();
        }
        return "https".equalsIgnoreCase(uri.getScheme()) ? 443 : 80;
    }

    private static boolean isStaffOnly(CurrentActor actor) {
        return !actor.roles().contains("SALES_MANAGER") && !actor.roles().contains("GENERAL_MANAGER");
    }

    private static void requireWriteRole(CurrentActor actor) {
        if (!actor.roles().contains("CAR_SALES_STAFF") && !actor.roles().contains("SALES_MANAGER")) {
            throw new AccessDeniedException("License image upload is restricted to CAR_SALES_STAFF and SALES_MANAGER");
        }
    }

    private static void requireReadRole(CurrentActor actor) {
        if (!actor.roles().contains("CAR_SALES_STAFF")
                && !actor.roles().contains("SALES_MANAGER")
                && !actor.roles().contains("GENERAL_MANAGER")) {
            throw new AccessDeniedException("License image read access denied");
        }
    }

    private static TestDriveException storageUnavailable() {
        return new TestDriveException(503, "STORAGE_SERVICE_UNAVAILABLE");
    }
}
