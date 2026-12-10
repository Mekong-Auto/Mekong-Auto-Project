package com.mekong.identity.service;

import com.mekong.identity.exception.IdentityBusinessException;
import org.springframework.http.HttpStatus;

public final class CustomerPhoneNormalizer {
    private CustomerPhoneNormalizer() {
    }

    public static String normalize(String value) {
        if (value == null) {
            throw invalidPhone();
        }
        String normalized = value.replaceAll("\\s+", "");
        if (normalized.startsWith("+84")) {
            normalized = "0" + normalized.substring(3);
        }
        if (!normalized.matches("0\\d{9}")) {
            throw invalidPhone();
        }
        return normalized;
    }

    public static String normalizeSearch(String value) {
        if (value == null) {
            return null;
        }
        String normalized = value.replaceAll("\\s+", "");
        if (normalized.startsWith("+84")) {
            normalized = "0" + normalized.substring(3);
        }
        if (!normalized.matches("[0-9]{1,10}")) {
            throw invalidPhone();
        }
        return normalized;
    }

    private static IdentityBusinessException invalidPhone() {
        return new IdentityBusinessException(
                HttpStatus.BAD_REQUEST, "INVALID_PHONE", "Số điện thoại phải có 10 chữ số và bắt đầu bằng 0.");
    }
}
