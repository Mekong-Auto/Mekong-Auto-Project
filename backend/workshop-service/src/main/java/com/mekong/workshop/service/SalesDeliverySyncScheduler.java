package com.mekong.workshop.service;

import com.mekong.workshop.dto.SalesDeliverySyncRunResponse;
import com.mekong.workshop.exception.BusinessException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

import java.util.concurrent.atomic.AtomicBoolean;

@Component
@ConditionalOnProperty(name = "workshop.sales.sync.scheduled-enabled", havingValue = "true")
public class SalesDeliverySyncScheduler {

    private static final Logger log = LoggerFactory.getLogger(SalesDeliverySyncScheduler.class);

    private final SalesDeliverySyncService syncService;
    private final boolean syncEnabled;
    private final boolean scheduledEnabled;
    private final String serviceToken;
    private final AtomicBoolean missingTokenLogged = new AtomicBoolean(false);

    public SalesDeliverySyncScheduler(
            SalesDeliverySyncService syncService,
            @Value("${workshop.sales.sync.enabled:false}") boolean syncEnabled,
            @Value("${workshop.sales.sync.scheduled-enabled:false}") boolean scheduledEnabled,
            @Value("${workshop.sales.sync.service-token:}") String serviceToken) {
        this.syncService = syncService;
        this.syncEnabled = syncEnabled;
        this.scheduledEnabled = scheduledEnabled;
        this.serviceToken = serviceToken;
    }

    @Scheduled(fixedDelayString = "${workshop.sales.sync.fixed-delay-ms:300000}")
    public void pollDeliveredVehicles() {
        if (!scheduledEnabled || !syncEnabled) {
            log.debug("Skipping scheduled Sales delivery sync (scheduledEnabled={}, syncEnabled={}).",
                    scheduledEnabled, syncEnabled);
            return;
        }
        if (!StringUtils.hasText(serviceToken)) {
            if (missingTokenLogged.compareAndSet(false, true)) {
                log.warn("Skipping scheduled Sales delivery sync: workshop.sales.sync.service-token is not configured.");
            }
            return;
        }
        missingTokenLogged.set(false);
        try {
            SalesDeliverySyncRunResponse result = syncService.syncIncremental();
            log.info("Scheduled Sales delivery sync finished: fetched={}, synced={}, updated={}, skipped={}, conflicts={}.",
                    result.fetched(), result.synced(), result.updated(), result.skipped(), result.conflicts());
        } catch (BusinessException exception) {
            if ("SALES_SYNC_ALREADY_RUNNING".equals(exception.getCode())) {
                log.debug("Scheduled Sales delivery sync skipped because another sync is already running.");
                return;
            }
            log.warn("Scheduled Sales delivery sync did not complete (code={}): {}",
                    exception.getCode(), exception.getMessage());
        } catch (RuntimeException exception) {
            log.warn("Scheduled Sales delivery sync failed unexpectedly: {}", exception.getMessage());
        }
    }
}
