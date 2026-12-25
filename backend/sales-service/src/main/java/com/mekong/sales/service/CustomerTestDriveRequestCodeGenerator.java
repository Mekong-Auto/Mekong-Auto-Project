package com.mekong.sales.service;

import com.mekong.sales.exception.CustomerTestDriveRequestException;
import com.mekong.sales.repository.CustomerTestDriveRequestRepository;
import jakarta.persistence.EntityManager;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Locale;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Component
public class CustomerTestDriveRequestCodeGenerator {
    private static final int MAX_SUFFIX = 9999;

    private final CustomerTestDriveRequestRepository requests;
    private final EntityManager entityManager;

    public CustomerTestDriveRequestCodeGenerator(
            CustomerTestDriveRequestRepository requests,
            EntityManager entityManager) {
        this.requests = requests;
        this.entityManager = entityManager;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public Code next(int year, int previousSuffix) {
        entityManager.createNativeQuery("SELECT pg_advisory_xact_lock(:key)")
                .setParameter("key", lockKey(year))
                .getSingleResult();
        String prefix = String.format(Locale.ROOT, "TDR-%04d-", year);
        int next = Math.max(previousSuffix, requests.maxRequestCodeSuffix("^" + prefix + "[0-9]{4}$")) + 1;
        for (int attempt = 0; attempt < 5 && next <= MAX_SUFFIX; attempt++, next++) {
            String code = prefix + String.format(Locale.ROOT, "%04d", next);
            if (!requests.existsByRequestCode(code)) {
                return new Code(year, next, code);
            }
        }
        throw new CustomerTestDriveRequestException(503, "TEST_DRIVE_REQUEST_CODE_GENERATION_FAILED");
    }

    public record Code(int year, int suffix, String value) { }

    static long lockKey(int year) {
        try {
            byte[] name = ("sales:customer-test-drive-request-code:" + year).getBytes(StandardCharsets.UTF_8);
            return ByteBuffer.wrap(MessageDigest.getInstance("SHA-256").digest(name)).getLong();
        } catch (NoSuchAlgorithmException failure) {
            throw new IllegalStateException("SHA-256 unavailable");
        }
    }
}
