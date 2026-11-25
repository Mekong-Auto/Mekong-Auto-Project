package com.mekong.sales.service;

import com.mekong.sales.exception.QuotationException;
import com.mekong.sales.repository.QuotationRepository;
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
public class QuotationCodeGenerator {
    private final QuotationRepository quotations;
    private final EntityManager entityManager;

    public QuotationCodeGenerator(QuotationRepository quotations, EntityManager entityManager) {
        this.quotations = quotations;
        this.entityManager = entityManager;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public String nextCode(int utcYear) {
        entityManager.createNativeQuery("SELECT pg_advisory_xact_lock(:key)")
                .setParameter("key", lockKey(utcYear)).getSingleResult();
        String prefix = String.format(Locale.ROOT, "BG-%04d-", utcYear);
        int next = quotations.maxCodeSuffix("^" + prefix + "[0-9]{4}$") + 1;
        for (int attempt = 0; attempt < 5 && next <= 9999; attempt++, next++) {
            String code = prefix + String.format(Locale.ROOT, "%04d", next);
            if (!quotations.existsByQuotationCode(code)) return code;
        }
        throw new QuotationException(503, "QUOTATION_CODE_GENERATION_FAILED");
    }

    static long lockKey(int utcYear) {
        try {
            byte[] name = ("sales:quotation-code:" + utcYear).getBytes(StandardCharsets.UTF_8);
            return ByteBuffer.wrap(MessageDigest.getInstance("SHA-256").digest(name)).getLong();
        } catch (NoSuchAlgorithmException failure) {
            throw new IllegalStateException("SHA-256 unavailable");
        }
    }
}
