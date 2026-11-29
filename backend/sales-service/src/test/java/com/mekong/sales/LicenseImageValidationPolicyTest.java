package com.mekong.sales;

import com.mekong.sales.exception.TestDriveException;
import com.mekong.sales.service.LicenseImageValidationPolicy;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;
import static org.junit.jupiter.api.Assertions.*;

class LicenseImageValidationPolicyTest {
    private final LicenseImageValidationPolicy policy =
            new LicenseImageValidationPolicy(1024 * 1024, 100, 100, 2500);

    @Test
    void acceptsValidPngAndJpeg() throws Exception {
        byte[] png = encodeImage("png", 20, 20);
        var resPng = policy.validate(new MockMultipartFile("file", "dl.png", "image/png", png));
        assertEquals("image/png", resPng.contentType());
        assertArrayEquals(png, resPng.bytes());

        byte[] jpg = encodeImage("jpg", 20, 20);
        var resJpg = policy.validate(new MockMultipartFile("file", "dl.jpg", "image/jpeg", jpg));
        assertEquals("image/jpeg", resJpg.contentType());
        assertArrayEquals(jpg, resJpg.bytes());
    }

    @Test
    void rejectsEmptyAndOversizedFiles() {
        var empty = new MockMultipartFile("file", "empty.jpg", "image/jpeg", new byte[0]);
        var exEmpty = assertThrows(TestDriveException.class, () -> policy.validate(empty));
        assertEquals(400, exEmpty.getStatus());

        var smallPolicy = new LicenseImageValidationPolicy(10, 100, 100, 2500);
        var tooBig = new MockMultipartFile("file", "big.jpg", "image/jpeg", new byte[11]);
        var exBig = assertThrows(TestDriveException.class, () -> smallPolicy.validate(tooBig));
        assertEquals(413, exBig.getStatus());
    }

    @Test
    void rejectsSvgPdfWebpWith415() {
        var svg = new MockMultipartFile("file", "a.svg", "image/svg+xml",
                "<svg xmlns='http://www.w3.org/2000/svg'></svg>".getBytes(StandardCharsets.UTF_8));
        assertEquals(415, assertThrows(TestDriveException.class, () -> policy.validate(svg)).getStatus());

        var pdf = new MockMultipartFile("file", "a.pdf", "application/pdf",
                "%PDF-1.4\n".getBytes(StandardCharsets.UTF_8));
        assertEquals(415, assertThrows(TestDriveException.class, () -> policy.validate(pdf)).getStatus());

        var webpDisguised = new MockMultipartFile("file", "a.webp", "application/octet-stream",
                new byte[] {'R', 'I', 'F', 'F', 0, 0, 0, 0, 'W', 'E', 'B', 'P'});
        assertEquals(415, assertThrows(TestDriveException.class, () -> policy.validate(webpDisguised)).getStatus());
    }

    @Test
    void rejectsSpoofedMimeCorruptDataAndOversizedPixelsWith422() throws Exception {
        byte[] png = encodeImage("png", 10, 10);
        var spoofed = new MockMultipartFile("file", "fake.jpg", "image/jpeg", png);
        assertEquals(422, assertThrows(TestDriveException.class, () -> policy.validate(spoofed)).getStatus());

        var corruptJpeg = new MockMultipartFile("file", "bad.jpg", "image/jpeg",
                new byte[] {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 0x00, 0x01});
        assertEquals(422, assertThrows(TestDriveException.class, () -> policy.validate(corruptJpeg)).getStatus());

        byte[] tooManyPixels = encodeImage("png", 60, 60); // 3600 > 2500
        var hugeImg = new MockMultipartFile("file", "huge.png", "image/png", tooManyPixels);
        var exPixels = assertThrows(TestDriveException.class, () -> policy.validate(hugeImg));
        assertEquals(422, exPixels.getStatus());
        assertEquals("TEST_DRIVE_LICENSE_IMAGE_DIMENSIONS_EXCEEDED", exPixels.getCode());
    }

    private static byte[] encodeImage(String format, int width, int height) throws Exception {
        BufferedImage image = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        assertTrue(ImageIO.write(image, format, out));
        return out.toByteArray();
    }
}
