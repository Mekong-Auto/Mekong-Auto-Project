package com.mekong.sales.service;

import com.mekong.sales.exception.LeadCodeGenerationException;
import com.mekong.sales.repository.LeadRepository;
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
public class LeadCodeGenerator {
    private static final int MAX_SUFFIX = 9999;

    private final LeadRepository leads;
    private final EntityManager entityManager;

    public LeadCodeGenerator(LeadRepository leads, EntityManager entityManager) {
        this.leads = leads;
        this.entityManager = entityManager;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public Code next(int utcYear, int previousSuffix) {
        entityManager.createNativeQuery("SELECT pg_advisory_xact_lock(:key)")
                .setParameter("key", lockKey(utcYear))
                .getSingleResult();
        String prefix = String.format(Locale.ROOT, "LEAD-%04d-", utcYear);
        int next = Math.max(previousSuffix, leads.maxLeadCodeSuffix("^" + prefix + "[0-9]{4}$")) + 1;
        for (int attempt = 0; attempt < 5 && next <= MAX_SUFFIX; attempt++, next++) {
            String code = prefix + String.format(Locale.ROOT, "%04d", next);
            if (!leads.existsByLeadCode(code)) {
                return new Code(utcYear, next, code);
            }
        }
        throw new LeadCodeGenerationException();
    }

    public record Code(int year, int suffix, String value) { }

    static long lockKey(int utcYear) {
        try {
            byte[] name = ("sales:lead-code:" + utcYear).getBytes(StandardCharsets.UTF_8);
            return ByteBuffer.wrap(MessageDigest.getInstance("SHA-256").digest(name)).getLong();
        } catch (NoSuchAlgorithmException failure) {
            throw new IllegalStateException("SHA-256 unavailable");
        }
    }
}
