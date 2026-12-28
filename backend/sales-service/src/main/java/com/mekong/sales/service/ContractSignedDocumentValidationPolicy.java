package com.mekong.sales.service;

import com.mekong.sales.exception.ContractException;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Locale;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

@Component
public class ContractSignedDocumentValidationPolicy {
    public static final long MAX_FILE_BYTES = 10L * 1024 * 1024;
    private static final int MAX_IMAGE_WIDTH = 10_000;
    private static final int MAX_IMAGE_HEIGHT = 10_000;
    private static final long MAX_IMAGE_PIXELS = 80_000_000L;

    public ValidatedDocument validate(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new ContractException(400, "CONTRACT_DOCUMENT_EMPTY");
        }
        String declaredType = normalizeDeclaredType(file.getContentType());
        if (declaredType != null && !isSupported(declaredType)) {
            throw new ContractException(415, "CONTRACT_DOCUMENT_UNSUPPORTED_TYPE");
        }
        byte[] bytes = readBounded(file);
        String detectedType = detectType(bytes);
        if (detectedType == null || (declaredType != null && !declaredType.equals(detectedType))) {
            throw new ContractException(422, "CONTRACT_DOCUMENT_INVALID");
        }
        if (!"application/pdf".equals(detectedType)) {
            verifyImage(bytes, detectedType);
        } else if (!hasPdfEndMarker(bytes)) {
            throw new ContractException(422, "CONTRACT_DOCUMENT_INVALID");
        }
        return new ValidatedDocument(detectedType, bytes);
    }

    private static byte[] readBounded(MultipartFile file) {
        if (file.getSize() > MAX_FILE_BYTES) {
            throw new ContractException(413, "CONTRACT_DOCUMENT_TOO_LARGE");
        }
        try (InputStream input = file.getInputStream()) {
            ByteArrayOutputStream output = new ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            long total = 0;
            int read;
            while ((read = input.read(buffer)) != -1) {
                total += read;
                if (total > MAX_FILE_BYTES) {
                    throw new ContractException(413, "CONTRACT_DOCUMENT_TOO_LARGE");
                }
                output.write(buffer, 0, read);
            }
            if (total == 0) {
                throw new ContractException(400, "CONTRACT_DOCUMENT_EMPTY");
            }
            return output.toByteArray();
        } catch (ContractException exception) {
            throw exception;
        } catch (IOException exception) {
            throw new ContractException(422, "CONTRACT_DOCUMENT_INVALID");
        }
    }

    private static String normalizeDeclaredType(String contentType) {
        if (contentType == null || contentType.isBlank()) return null;
        String normalized = contentType.split(";", 2)[0].trim().toLowerCase(Locale.ROOT);
        return "application/octet-stream".equals(normalized) ? null : normalized;
    }

    private static boolean isSupported(String contentType) {
        return "application/pdf".equals(contentType)
                || "image/jpeg".equals(contentType)
                || "image/png".equals(contentType);
    }

    private static String detectType(byte[] bytes) {
        if (bytes.length >= 5
                && bytes[0] == '%'
                && bytes[1] == 'P'
                && bytes[2] == 'D'
                && bytes[3] == 'F'
                && bytes[4] == '-') {
            return "application/pdf";
        }
        if (bytes.length >= 3
                && (bytes[0] & 0xFF) == 0xFF
                && (bytes[1] & 0xFF) == 0xD8
                && (bytes[2] & 0xFF) == 0xFF) {
            return "image/jpeg";
        }
        byte[] png = {(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A};
        if (bytes.length >= png.length) {
            for (int index = 0; index < png.length; index++) {
                if (bytes[index] != png[index]) return null;
            }
            return "image/png";
        }
        return null;
    }

    private static boolean hasPdfEndMarker(byte[] bytes) {
        byte[] marker = "%%EOF".getBytes(java.nio.charset.StandardCharsets.US_ASCII);
        int start = Math.max(0, bytes.length - 1024);
        for (int index = bytes.length - marker.length; index >= start; index--) {
            boolean matches = true;
            for (int offset = 0; offset < marker.length; offset++) {
                if (bytes[index + offset] != marker[offset]) {
                    matches = false;
                    break;
                }
            }
            if (matches) return true;
        }
        return false;
    }

    private static void verifyImage(byte[] bytes, String contentType) {
        try (ImageInputStream input = ImageIO.createImageInputStream(new java.io.ByteArrayInputStream(bytes))) {
            if (input == null) throw new ContractException(422, "CONTRACT_DOCUMENT_INVALID");
            var readers = ImageIO.getImageReaders(input);
            if (!readers.hasNext()) throw new ContractException(422, "CONTRACT_DOCUMENT_INVALID");
            ImageReader reader = readers.next();
            try {
                reader.setInput(input, true, true);
                String format = reader.getFormatName().toLowerCase(Locale.ROOT);
                boolean matches = ("jpeg".equals(format) && "image/jpeg".equals(contentType))
                        || ("png".equals(format) && "image/png".equals(contentType));
                int width = reader.getWidth(0);
                int height = reader.getHeight(0);
                long pixels = (long) width * height;
                if (!matches || width <= 0 || height <= 0
                        || width > MAX_IMAGE_WIDTH || height > MAX_IMAGE_HEIGHT
                        || pixels > MAX_IMAGE_PIXELS) {
                    throw new ContractException(422, "CONTRACT_DOCUMENT_INVALID");
                }
            } finally {
                reader.dispose();
            }
        } catch (IOException exception) {
            throw new ContractException(422, "CONTRACT_DOCUMENT_INVALID");
        }
    }

    public record ValidatedDocument(String contentType, byte[] bytes) { }
}
