package com.mekong.sales.repository;

import com.mekong.sales.config.TestDriveProperties;
import com.mekong.sales.exception.TestDriveException;
import jakarta.persistence.EntityManager;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Arrays;
import org.springframework.stereotype.Repository;

@Repository
public class TestDriveLockRepository {
    private final EntityManager entityManager;
    private final TestDriveProperties properties;
    public TestDriveLockRepository(EntityManager entityManager, TestDriveProperties properties) {
        this.entityManager = entityManager; this.properties = properties;
    }
    public void configureTimeout() {
        entityManager.createNativeQuery("SET LOCAL lock_timeout = '" + (properties.lockTimeoutSeconds() * 1000L) + "ms'").executeUpdate();
    }
    public void acquire(String... resources) {
        long[] keys = Arrays.stream(resources).mapToLong(TestDriveLockRepository::key).distinct().sorted().toArray();
        try {
            for (long key : keys) {
                // Same transaction/connection as JPA writes. Verify PostgreSQL's void result mapping in live checks.
                entityManager.createNativeQuery("SELECT pg_advisory_xact_lock(:key)").setParameter("key", key).getSingleResult();
            }
        } catch (RuntimeException exception) {
            if (TestDriveException.isLockTimeout(exception)) throw TestDriveException.lockTimeout();
            throw exception;
        }
    }
    static long key(String resource) {
        try {
            return ByteBuffer.wrap(MessageDigest.getInstance("SHA-256")
                    .digest(("sales:test-drive:" + resource).getBytes(StandardCharsets.UTF_8))).getLong();
        } catch (NoSuchAlgorithmException exception) { throw new IllegalStateException("SHA-256 unavailable"); }
    }
}
