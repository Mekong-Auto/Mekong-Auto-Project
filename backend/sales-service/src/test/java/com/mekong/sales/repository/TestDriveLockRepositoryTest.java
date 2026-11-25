package com.mekong.sales.repository;

import com.mekong.sales.config.TestDriveProperties;
import com.mekong.sales.exception.TestDriveException;
import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;
import java.sql.SQLException;
import java.util.Arrays;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class TestDriveLockRepositoryTest {
    @Test void timeoutAndSortedDistinctKeysUseSameEntityManager() {
        var em = mock(EntityManager.class); var query = mock(Query.class); var timeout = mock(Query.class);
        when(em.createNativeQuery("SET LOCAL lock_timeout = '5000ms'")).thenReturn(timeout);
        when(em.createNativeQuery("SELECT pg_advisory_xact_lock(:key)")).thenReturn(query);
        when(query.setParameter(eq("key"), any())).thenReturn(query);
        var locks = new TestDriveLockRepository(em, new TestDriveProperties(60, 5));
        locks.configureTimeout(); locks.acquire("vin:TSTP5XXX000000001", "staff:TEST-P5", "vin:TSTP5XXX000000001");
        verify(timeout).executeUpdate();
        var keys = org.mockito.ArgumentCaptor.forClass(Long.class); verify(query, times(2)).setParameter(eq("key"), keys.capture());
        assertThat(keys.getAllValues()).isSorted(); assertThat(keys.getAllValues()).doesNotHaveDuplicates();
        assertThat(TestDriveLockRepository.key("vin:TEST-P5")).isNotEqualTo(TestDriveLockRepository.key("staff:TEST-P5"));
        verify(query, times(2)).getSingleResult();
    }
    @Test void advisoryTimeoutIsExplicit503AndOtherFailuresAreNotHidden() {
        var em = mock(EntityManager.class); var query = mock(Query.class);
        when(em.createNativeQuery(anyString())).thenReturn(query); when(query.setParameter(eq("key"), any())).thenReturn(query);
        when(query.getSingleResult()).thenThrow(new jakarta.persistence.PersistenceException(new SQLException("private", "55P03")));
        var locks = new TestDriveLockRepository(em, new TestDriveProperties(60, 5));
        assertThatThrownBy(() -> locks.acquire("vin:TEST-P5")).isInstanceOfSatisfying(TestDriveException.class,
                e -> { assertThat(e.getStatus()).isEqualTo(503); assertThat(e.getCode()).isEqualTo("TEST_DRIVE_LOCK_TIMEOUT"); });
        doThrow(new jakarta.persistence.PersistenceException("void mapping fixture")).when(query).getSingleResult();
        assertThatThrownBy(() -> locks.acquire("vin:TEST-P5")).isInstanceOf(jakarta.persistence.PersistenceException.class);
    }
    @Test void conflictQueryUsesOpenIntervalScheduledAndExcludesSelf() throws Exception {
        for (String name : Arrays.asList("conflictsVin", "conflictsStaff")) {
            var method = Arrays.stream(TestDriveRepository.class.getMethods()).filter(m -> m.getName().equals(name)).findFirst().orElseThrow();
            var query = method.getAnnotation(org.springframework.data.jpa.repository.Query.class);
            assertThat(query.nativeQuery()).isTrue();
            assertThat(query.value()).contains("a.status = 'SCHEDULED'", "a.appointment_date < :newEnd",
                    "COALESCE(a.end_at, a.appointment_date + make_interval(mins => :slotMinutes)) > :newStart",
                    "a.appointment_id <> CAST(:excluded AS uuid)");
        }
    }
}
