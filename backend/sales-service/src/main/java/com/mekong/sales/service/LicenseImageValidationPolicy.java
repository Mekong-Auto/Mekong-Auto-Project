package com.mekong.sales.service;

import com.mekong.sales.exception.TestDriveException;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Iterator;
import java.util.Locale;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

@Component
public class LicenseImageValidationPolicy {
    public static final String JPEG = "image/jpeg";
    public static final String PNG = "image/png";

    private static final byte[] PNG_MAGIC = new byte[] {(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A};

    private final long maxFileBytes;
    private final int maxPixelWidth;
    private final int maxPixelHeight;
    private final long maxTotalPixels;

    public LicenseImageValidationPolicy(
            @Value("${sales.license-storage.max-file-bytes:5242880}") long maxFileBytes,
            @Value("${sales.license-storage.max-pixel-width:8000}") int maxPixelWidth,
            @Value("${sales.license-storage.max-pixel-height:8000}") int maxPixelHeight,
            @Value("${sales.license-storage.max-total-pixels:25000000}") long maxTotalPixels) {
        this.maxFileBytes = maxFileBytes;
        this.maxPixelWidth = maxPixelWidth;
        this.maxPixelHeight = maxPixelHeight;
        this.maxTotalPixels = maxTotalPixels;
    }

    public ValidatedLicenseImage validate(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new TestDriveException(400, "TEST_DRIVE_LICENSE_IMAGE_EMPTY");
        }

        String declaredType = normalizeDeclaredContentType(file.getContentType());
        if (declaredType != null && !JPEG.equals(declaredType) && !PNG.equals(declaredType)) {
            throw new TestDriveException(415, "TEST_DRIVE_LICENSE_IMAGE_UNSUPPORTED_MEDIA_TYPE");
        }

        byte[] bytes = readBounded(file);
        if (bytes.length == 0) {
            throw new TestDriveException(400, "TEST_DRIVE_LICENSE_IMAGE_EMPTY");
        }

        if (isUnsupportedKnownFormat(bytes)) {
            throw new TestDriveException(415, "TEST_DRIVE_LICENSE_IMAGE_UNSUPPORTED_MEDIA_TYPE");
        }

        String detectedType = detectSupportedMagic(bytes);
        if (detectedType == null) {
            throw new TestDriveException(422, "TEST_DRIVE_LICENSE_IMAGE_INVALID");
        }
        if (declaredType != null && !declaredType.equals(detectedType)) {
            throw new TestDriveException(422, "TEST_DRIVE_LICENSE_IMAGE_INVALID");
        }

        verifyDecodeAndDimensions(bytes, detectedType);
        return new ValidatedLicenseImage(detectedType, bytes);
    }

    private byte[] readBounded(MultipartFile file) {
        if (file.getSize() > maxFileBytes) {
            throw new TestDriveException(413, "TEST_DRIVE_LICENSE_IMAGE_TOO_LARGE");
        }
        try (InputStream in = file.getInputStream()) {
            ByteArrayOutputStream buffer = new ByteArrayOutputStream();
            byte[] chunk = new byte[8192];
            long total = 0;
            int read;
            while ((read = in.read(chunk)) != -1) {
                total += read;
                if (total > maxFileBytes) {
                    throw new TestDriveException(413, "TEST_DRIVE_LICENSE_IMAGE_TOO_LARGE");
                }
                buffer.write(chunk, 0, read);
            }
            return buffer.toByteArray();
        } catch (TestDriveException ex) {
            throw ex;
        } catch (IOException ex) {
            throw new TestDriveException(422, "TEST_DRIVE_LICENSE_IMAGE_INVALID");
        }
    }

    private static String normalizeDeclaredContentType(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String base = raw.split(";", 2)[0].strip().toLowerCase(Locale.ROOT);
        if ("application/octet-stream".equals(base)) {
            return null;
        }
        if ("image/jpg".equals(base)) {
            return JPEG;
        }
        return base;
    }

    private static String detectSupportedMagic(byte[] bytes) {
        if (bytes.length >= 3
                && (bytes[0] & 0xFF) == 0xFF
                && (bytes[1] & 0xFF) == 0xD8
                && (bytes[2] & 0xFF) == 0xFF) {
            return JPEG;
        }
        if (bytes.length >= PNG_MAGIC.length) {
            boolean png = true;
            for (int i = 0; i < PNG_MAGIC.length; i++) {
                if (bytes[i] != PNG_MAGIC[i]) {
                    png = false;
                    break;
                }
            }
            if (png) {
                return PNG;
            }
        }
        return null;
    }

    private static boolean isUnsupportedKnownFormat(byte[] bytes) {
        if (bytes.length >= 4 && bytes[0] == '%' && bytes[1] == 'P' && bytes[2] == 'D' && bytes[3] == 'F') {
            return true;
        }
        if (bytes.length >= 12
                && bytes[0] == 'R' && bytes[1] == 'I' && bytes[2] == 'F' && bytes[3] == 'F'
                && bytes[8] == 'W' && bytes[9] == 'E' && bytes[10] == 'B' && bytes[11] == 'P') {
            return true;
        }
        int prefixLen = Math.min(bytes.length, 256);
        String prefix = new String(bytes, 0, prefixLen, StandardCharsets.UTF_8).stripLeading().toLowerCase(Locale.ROOT);
        return prefix.startsWith("<svg") || (prefix.startsWith("<?xml") && prefix.contains("<svg"));
    }

    private void verifyDecodeAndDimensions(byte[] bytes, String detectedType) {
        String formatName = JPEG.equals(detectedType) ? "jpeg" : "png";
        try (ImageInputStream iis = ImageIO.createImageInputStream(new ByteArrayInputStream(bytes))) {
            if (iis == null) {
                throw new TestDriveException(422, "TEST_DRIVE_LICENSE_IMAGE_INVALID");
            }
            Iterator<ImageReader> readers = ImageIO.getImageReadersByFormatName(formatName);
            if (!readers.hasNext()) {
                throw new TestDriveException(422, "TEST_DRIVE_LICENSE_IMAGE_INVALID");
            }
            ImageReader reader = readers.next();
            try {
                reader.setInput(iis, true, true);
                int width = reader.getWidth(0);
                int height = reader.getHeight(0);
                long totalPixels = (long) width * height;
                if (width <= 0 || height <= 0) {
                    throw new TestDriveException(422, "TEST_DRIVE_LICENSE_IMAGE_INVALID");
                }
                if (width > maxPixelWidth || height > maxPixelHeight || totalPixels > maxTotalPixels) {
                    throw new TestDriveException(422, "TEST_DRIVE_LICENSE_IMAGE_DIMENSIONS_EXCEEDED");
                }
                BufferedImage decoded = reader.read(0);
                if (decoded == null) {
                    throw new TestDriveException(422, "TEST_DRIVE_LICENSE_IMAGE_INVALID");
                }
            } finally {
                reader.dispose();
            }
        } catch (TestDriveException ex) {
            throw ex;
        } catch (IOException | RuntimeException ex) {
            throw new TestDriveException(422, "TEST_DRIVE_LICENSE_IMAGE_INVALID");
        }
    }

    public record ValidatedLicenseImage(String contentType, byte[] bytes) {
    }
}
