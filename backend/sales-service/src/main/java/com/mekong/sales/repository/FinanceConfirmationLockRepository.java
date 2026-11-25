package com.mekong.sales.repository;

import jakarta.persistence.EntityManager;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.OffsetDateTime;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class FinanceConfirmationLockRepository {
    private final EntityManager entityManager;
    private final JdbcTemplate jdbc;

    public FinanceConfirmationLockRepository(EntityManager entityManager, JdbcTemplate jdbc) {
        this.entityManager = entityManager;
        this.jdbc = jdbc;
    }

    public void acquireDeposit(UUID depositId) {
        entityManager.createNativeQuery("SELECT pg_advisory_xact_lock(:key)")
                .setParameter("key", depositKey(depositId)).getSingleResult();
    }

    public OffsetDateTime currentTime() {
        // CURRENT_TIMESTAMP predates a potentially long wait for the row lock.
        return jdbc.queryForObject("SELECT clock_timestamp()",
                (row, index) -> row.getObject(1, OffsetDateTime.class));
    }

    static long depositKey(UUID depositId) {
        try {
            byte[] resource = ("sales:finance-confirmation:deposit:" + depositId)
                    .getBytes(StandardCharsets.UTF_8);
            return ByteBuffer.wrap(MessageDigest.getInstance("SHA-256").digest(resource)).getLong();
        } catch (NoSuchAlgorithmException failure) {
            throw new IllegalStateException("SHA-256 unavailable");
        }
    }
}
