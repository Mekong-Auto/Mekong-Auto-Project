package com.mekong.sales.repository;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class VinReservationExpiryRepository {
    private static final String ELIGIBLE = """
            status = 'PENDING_DEPOSIT' AND expires_at < :now
            AND NOT EXISTS (
                SELECT 1 FROM public.sales_contracts c
                WHERE c.reservation_id = vin_reservations.reservation_id
                  AND c.contract_status <> 'CANCELLED'
            )
            """;
    private final NamedParameterJdbcTemplate jdbc;

    public VinReservationExpiryRepository(JdbcTemplate jdbc) { this.jdbc = new NamedParameterJdbcTemplate(jdbc); }

    public List<ExpiredReservation> expirePending(OffsetDateTime now) {
        return expire(ELIGIBLE, new MapSqlParameterSource("now", now));
    }

    public List<ExpiredReservation> expirePendingForVin(String vin, OffsetDateTime now) {
        return expire(ELIGIBLE + " AND vin = :vin", new MapSqlParameterSource("now", now).addValue("vin", vin));
    }

    private List<ExpiredReservation> expire(String eligible, MapSqlParameterSource arguments) {
        // In READ COMMITTED the UPDATE gets a fresh snapshot after taking the reservation locks.
        // A single UPDATE could otherwise miss a contract committed while waiting for the row.
        var ids = jdbc.queryForList("SELECT reservation_id FROM public.vin_reservations WHERE " + eligible
                + " ORDER BY reservation_id FOR UPDATE SKIP LOCKED", arguments, UUID.class);
        if (ids.isEmpty()) return List.of();
        String update = """
                UPDATE public.vin_reservations
                SET status = 'EXPIRED', release_reason = 'HOLD_EXPIRED'
                WHERE reservation_id IN (:ids) AND
                """ + eligible + " RETURNING reservation_id, status, expires_at, updated_at";
        return jdbc.query(update, arguments.addValue("ids", ids), (row, index) ->
                new ExpiredReservation(row.getObject("reservation_id", UUID.class), row.getString("status"),
                        row.getObject("expires_at", OffsetDateTime.class), row.getObject("updated_at", OffsetDateTime.class)));
    }

    public record ExpiredReservation(UUID id, String status, OffsetDateTime expiresAt, OffsetDateTime updatedAt) { }
}
