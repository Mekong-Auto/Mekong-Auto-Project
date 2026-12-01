package com.mekong.sales.dto.response;

import java.util.UUID;

public record LicenseImageUploadResponse(
        UUID imageId,
        String licenseImageUrl,
        String contentType,
        long sizeBytes) {
    @Override
    public String toString() {
        return "LicenseImageUploadResponse";
    }
}
