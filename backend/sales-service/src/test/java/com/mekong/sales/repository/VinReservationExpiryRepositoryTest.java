package com.mekong.sales.repository;

import com.mekong.sales.service.VinReservationExpiryJob;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.PreparedStatementCreator;
import org.springframework.jdbc.core.RowMapper;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class VinReservationExpiryRepositoryTest {
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final VinReservationExpiryRepository expiry = new VinReservationExpiryRepository(jdbc);
    private final OffsetDateTime now = OffsetDateTime.parse("2026-11-23T01:00:00.123456Z");

    @Test void jobUsesFreshSnapshotForSinglePendingOnlyUpdate() throws Exception {
        var id = UUID.randomUUID();
        when(jdbc.query(any(PreparedStatementCreator.class), any(RowMapper.class))).thenReturn(List.of(id), List.of());
        var clock = Clock.fixed(Instant.parse("2026-11-23T01:00:00.123456789Z"), ZoneOffset.UTC);
        new VinReservationExpiryJob(expiry, clock).expireReservations();
        var queries = org.mockito.ArgumentCaptor.forClass(PreparedStatementCreator.class);
        verify(jdbc, times(2)).query(queries.capture(), any(RowMapper.class));
        String locking = sql(queries.getAllValues().getFirst());
        assertThat(locking).contains("FOR UPDATE SKIP LOCKED").doesNotContain("AND vin =");
        String update = sql(queries.getAllValues().getLast());
        assertThat(update).contains("status = 'PENDING_DEPOSIT' AND expires_at < ?",
                "release_reason = 'HOLD_EXPIRED'", "RETURNING reservation_id", "reservation_id IN (?)");
        for (String sql : List.of(locking,update)) assertThat(sql).contains("AND NOT EXISTS",
                "c.reservation_id = vin_reservations.reservation_id", "c.contract_status <> 'CANCELLED'");
    }

    @Test void lazyExpiryIsRestrictedToTheLockedVinAndNoCandidatesDoesNotUpdate() throws Exception {
        when(jdbc.query(any(PreparedStatementCreator.class), any(RowMapper.class))).thenReturn(List.of());
        expiry.expirePendingForVin("MR0BA8CD4N0024201", now);
        var query = org.mockito.ArgumentCaptor.forClass(PreparedStatementCreator.class);
        verify(jdbc).query(query.capture(), any(RowMapper.class));
        assertThat(sql(query.getValue())).contains("AND vin = ?", "FOR UPDATE SKIP LOCKED", "AND NOT EXISTS");
    }

    private String sql(PreparedStatementCreator creator) throws Exception {
        var connection = mock(Connection.class);
        when(connection.prepareStatement(anyString())).thenReturn(mock(PreparedStatement.class));
        creator.createPreparedStatement(connection);
        var sql = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(connection).prepareStatement(sql.capture());
        return sql.getValue();
    }
}
