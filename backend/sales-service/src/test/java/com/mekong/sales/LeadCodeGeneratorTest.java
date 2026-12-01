package com.mekong.sales;

import com.mekong.sales.exception.LeadCodeGenerationException;
import com.mekong.sales.repository.LeadRepository;
import com.mekong.sales.service.LeadCodeGenerator;
import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class LeadCodeGeneratorTest {
    private final LeadRepository leads = mock(LeadRepository.class);
    private final EntityManager entityManager = mock(EntityManager.class);
    private final Query lockQuery = mock(Query.class);
    private final LeadCodeGenerator generator = new LeadCodeGenerator(leads, entityManager);

    @BeforeEach
    void setup() {
        when(entityManager.createNativeQuery("SELECT pg_advisory_xact_lock(:key)")).thenReturn(lockQuery);
        when(lockQuery.setParameter(eq("key"), anyLong())).thenReturn(lockQuery);
        when(lockQuery.getSingleResult()).thenReturn(null);
    }

    @Test
    void acquiresAdvisoryLockBeforeReadingMaxAndContinuesAfterSeed() {
        when(leads.maxLeadCodeSuffix("^LEAD-2026-[0-9]{4}$")).thenReturn(1000);
        when(leads.existsByLeadCode("LEAD-2026-1001")).thenReturn(false);

        LeadCodeGenerator.Code code = generator.next(2026, 0);

        assertThat(code.year()).isEqualTo(2026);
        assertThat(code.suffix()).isEqualTo(1001);
        assertThat(code.value()).isEqualTo("LEAD-2026-1001");

        var order = inOrder(entityManager, lockQuery, leads);
        order.verify(entityManager).createNativeQuery("SELECT pg_advisory_xact_lock(:key)");
        order.verify(lockQuery).setParameter(eq("key"), anyLong());
        order.verify(lockQuery).getSingleResult();
        order.verify(leads).maxLeadCodeSuffix("^LEAD-2026-[0-9]{4}$");
        order.verify(leads).existsByLeadCode("LEAD-2026-1001");
    }

    @Test
    void respectsPreviousSuffixAndSkipsExistingCodes() {
        when(leads.maxLeadCodeSuffix("^LEAD-2026-[0-9]{4}$")).thenReturn(1000);
        when(leads.existsByLeadCode("LEAD-2026-1003")).thenReturn(true);
        when(leads.existsByLeadCode("LEAD-2026-1004")).thenReturn(false);

        LeadCodeGenerator.Code code = generator.next(2026, 1002);

        assertThat(code.suffix()).isEqualTo(1004);
        assertThat(code.value()).isEqualTo("LEAD-2026-1004");
    }

    @Test
    void rejectsWhenRangeExceeds9999OrRetriesExhausted() {
        when(leads.maxLeadCodeSuffix("^LEAD-2026-[0-9]{4}$")).thenReturn(9999);
        assertThatThrownBy(() -> generator.next(2026, 0))
                .isInstanceOf(LeadCodeGenerationException.class);

        when(leads.maxLeadCodeSuffix("^LEAD-2026-[0-9]{4}$")).thenReturn(1000);
        when(leads.existsByLeadCode(anyString())).thenReturn(true);
        assertThatThrownBy(() -> generator.next(2026, 0))
                .isInstanceOf(LeadCodeGenerationException.class);
        verify(leads, times(5)).existsByLeadCode(anyString());
    }

    @Test
    void requiresMandatoryTransactionPropagation() throws NoSuchMethodException {
        Transactional tx = LeadCodeGenerator.class
                .getMethod("next", int.class, int.class)
                .getAnnotation(Transactional.class);
        assertThat(tx).isNotNull();
        assertThat(tx.propagation()).isEqualTo(Propagation.MANDATORY);
    }
}
