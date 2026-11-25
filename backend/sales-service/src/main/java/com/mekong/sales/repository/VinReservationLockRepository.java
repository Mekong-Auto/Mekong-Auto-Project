package com.mekong.sales.repository;

import com.mekong.sales.config.VinReservationProperties;
import jakarta.persistence.EntityManager;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.OffsetDateTime;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class VinReservationLockRepository {
    private final EntityManager entityManager;
    private final JdbcTemplate jdbc;
    private final VinReservationProperties properties;

    public VinReservationLockRepository(EntityManager entityManager, JdbcTemplate jdbc, VinReservationProperties properties) {
        this.entityManager = entityManager;
        this.jdbc = jdbc;
        this.properties = properties;
    }

    public OffsetDateTime transactionTimestamp() {
        return jdbc.queryForObject("SELECT CURRENT_TIMESTAMP", (row, index) -> row.getObject(1, OffsetDateTime.class));
    }

    public void configureTimeout() {
        entityManager.createNativeQuery("SET LOCAL lock_timeout = '" + (properties.lockTimeoutSeconds() * 1000L) + "ms'")
                .executeUpdate();
    }

    public void acquireVin(String vin) {
        entityManager.createNativeQuery("SELECT pg_advisory_xact_lock(:key)").setParameter("key", key(vin)).getSingleResult();
    }

    static long key(String vin) {
        try {
            byte[] resource = ("sales:vin-reservation:vin:" + vin).getBytes(StandardCharsets.UTF_8);
            return ByteBuffer.wrap(MessageDigest.getInstance("SHA-256").digest(resource)).getLong();
        } catch (NoSuchAlgorithmException failure) {
            throw new IllegalStateException("SHA-256 unavailable");
        }
    }
}
