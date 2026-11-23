package com.mekong.sales.service;

import com.mekong.sales.exception.QuotationException;
import com.mekong.sales.repository.QuotationRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class QuotationCodeGeneratorTest {
    private final EntityManager entityManager = mock(EntityManager.class);
    private final Query lock = mock(Query.class);
    private final QuotationRepository quotations = mock(QuotationRepository.class);
    private final QuotationCodeGenerator generator = new QuotationCodeGenerator(quotations, entityManager);

    @BeforeEach void prepareLock() {
        when(entityManager.createNativeQuery("SELECT pg_advisory_xact_lock(:key)")).thenReturn(lock);
        when(lock.setParameter("key", QuotationCodeGenerator.lockKey(2026))).thenReturn(lock);
    }

    @Test void locksYearBeforeReadingSuffixAndCheckingCandidates() {
        when(quotations.maxCodeSuffix("^BG-2026-[0-9]{4}$")).thenReturn(201);
        when(quotations.existsByQuotationCode("BG-2026-0202")).thenReturn(true);
        assertThat(generator.nextCode(2026)).isEqualTo("BG-2026-0203");
        var order = inOrder(entityManager, lock, quotations);
        order.verify(entityManager).createNativeQuery("SELECT pg_advisory_xact_lock(:key)");
        order.verify(lock).setParameter("key", QuotationCodeGenerator.lockKey(2026));
        order.verify(lock).getSingleResult();
        order.verify(quotations).maxCodeSuffix("^BG-2026-[0-9]{4}$");
        order.verify(quotations).existsByQuotationCode("BG-2026-0202");
        order.verify(quotations).existsByQuotationCode("BG-2026-0203");
        verifyNoMoreInteractions(entityManager, lock, quotations);
        assertThat(QuotationCodeGenerator.lockKey(2026)).isNotEqualTo(QuotationCodeGenerator.lockKey(2027));
    }

    @Test void failsAtFiveCollisionsOrWhenTheYearIsFull() {
        when(quotations.existsByQuotationCode(anyString())).thenReturn(true);
        assertExhausted();
        verify(quotations, times(5)).existsByQuotationCode(anyString());
        clearInvocations(quotations);
        when(quotations.maxCodeSuffix(anyString())).thenReturn(9999);
        assertExhausted();
        verify(quotations, never()).existsByQuotationCode(anyString());
    }

    private void assertExhausted() {
        assertThatThrownBy(() -> generator.nextCode(2026)).isInstanceOfSatisfying(QuotationException.class, error -> {
            assertThat(error.getStatus()).isEqualTo(503);
            assertThat(error.getCode()).isEqualTo("QUOTATION_CODE_GENERATION_FAILED");
        });
    }
}
