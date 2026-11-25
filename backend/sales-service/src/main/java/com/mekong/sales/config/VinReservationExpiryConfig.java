package com.mekong.sales.config;

import com.mekong.sales.repository.VinReservationExpiryRepository;
import com.mekong.sales.service.VinReservationExpiryJob;
import java.time.Clock;
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

@Configuration(proxyBeanMethods = false)
@EnableScheduling
@ConditionalOnExpression("${sales.features.vin-reservations-enabled:false} && ${sales.vin-reservation.expiry-job-enabled:false}")
public class VinReservationExpiryConfig {
    @Bean
    VinReservationExpiryJob vinReservationExpiryJob(VinReservationExpiryRepository expiry, Clock clock) {
        return new VinReservationExpiryJob(expiry, clock);
    }
}
