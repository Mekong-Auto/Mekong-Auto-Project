package com.mekong.sales.service;

import com.mekong.sales.exception.ContractException;
import com.mekong.sales.repository.ContractRepository;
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
public class ContractNumberGenerator {
    private final ContractRepository contracts;
    private final EntityManager entityManager;

    public ContractNumberGenerator(ContractRepository contracts, EntityManager entityManager) {
        this.contracts = contracts;
        this.entityManager = entityManager;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public Number next(int utcYear, int previousSuffix) {
        entityManager.createNativeQuery("SELECT pg_advisory_xact_lock(:key)")
                .setParameter("key", lockKey(utcYear)).getSingleResult();
        String prefix = String.format(Locale.ROOT, "HDMB-%04d-", utcYear);
        int next = Math.max(previousSuffix, contracts.maxContractNumberSuffix("^" + prefix + "[0-9]{4}$")) + 1;
        if (next > 9999) throw new ContractException(503, "CONTRACT_NUMBER_GENERATION_FAILED");
        return new Number(utcYear, next, prefix + String.format(Locale.ROOT, "%04d", next));
    }

    public record Number(int year, int suffix, String value) { }

    static long lockKey(int utcYear) {
        try {
            byte[] name = ("sales:contract-number:" + utcYear).getBytes(StandardCharsets.UTF_8);
            return ByteBuffer.wrap(MessageDigest.getInstance("SHA-256").digest(name)).getLong();
        } catch (NoSuchAlgorithmException failure) {
            throw new IllegalStateException("SHA-256 unavailable");
        }
    }
}
