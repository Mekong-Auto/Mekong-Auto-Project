package com.mekong.sales.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("sales.license-storage")
public record LicenseImageStorageProperties(
        String endpoint,
        String bucket,
        String accessKey,
        String secretKey,
        String publicOrigin,
        long maxFileBytes,
        int maxPixelWidth,
        int maxPixelHeight,
        long maxTotalPixels,
        long connectTimeoutMs,
        long readTimeoutMs) {

    public static final long DEFAULT_MAX_FILE_BYTES = 5L * 1024 * 1024;
    public static final int DEFAULT_MAX_PIXEL_WIDTH = 8000;
    public static final int DEFAULT_MAX_PIXEL_HEIGHT = 8000;
    public static final long DEFAULT_MAX_TOTAL_PIXELS = 25_000_000L;
    public static final long DEFAULT_CONNECT_TIMEOUT_MS = 3000L;
    public static final long DEFAULT_READ_TIMEOUT_MS = 5000L;

    public LicenseImageStorageProperties {
        maxFileBytes = maxFileBytes > 0 ? maxFileBytes : DEFAULT_MAX_FILE_BYTES;
        maxPixelWidth = maxPixelWidth > 0 ? maxPixelWidth : DEFAULT_MAX_PIXEL_WIDTH;
        maxPixelHeight = maxPixelHeight > 0 ? maxPixelHeight : DEFAULT_MAX_PIXEL_HEIGHT;
        maxTotalPixels = maxTotalPixels > 0 ? maxTotalPixels : DEFAULT_MAX_TOTAL_PIXELS;
        connectTimeoutMs = connectTimeoutMs > 0 ? connectTimeoutMs : DEFAULT_CONNECT_TIMEOUT_MS;
        readTimeoutMs = readTimeoutMs > 0 ? readTimeoutMs : DEFAULT_READ_TIMEOUT_MS;
    }

    @Override
    public String toString() {
        return "LicenseImageStorageProperties["
                + "endpoint=" + endpoint
                + ", bucket=" + bucket
                + ", accessKey=[REDACTED]"
                + ", secretKey=[REDACTED]"
                + ", publicOrigin=" + publicOrigin
                + ", maxFileBytes=" + maxFileBytes
                + ", maxPixelWidth=" + maxPixelWidth
                + ", maxPixelHeight=" + maxPixelHeight
                + ", maxTotalPixels=" + maxTotalPixels
                + ", connectTimeoutMs=" + connectTimeoutMs
                + ", readTimeoutMs=" + readTimeoutMs
                + "]";
    }
}
