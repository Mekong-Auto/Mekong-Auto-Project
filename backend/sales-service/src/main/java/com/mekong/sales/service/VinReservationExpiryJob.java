package com.mekong.sales.service;

import com.mekong.sales.repository.VinReservationExpiryRepository;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Isolation;

public class VinReservationExpiryJob {
    private final VinReservationExpiryRepository expiry;
    private final Clock clock;

    public VinReservationExpiryJob(VinReservationExpiryRepository expiry, Clock clock) {
        this.expiry = expiry;
        this.clock = clock;
    }

    @Scheduled(fixedDelayString = "${sales.vin-reservation.expiry-interval-ms:60000}")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void expireReservations() {
        expiry.expirePending(OffsetDateTime.now(clock).withOffsetSameInstant(ZoneOffset.UTC).truncatedTo(ChronoUnit.MICROS));
    }
}
