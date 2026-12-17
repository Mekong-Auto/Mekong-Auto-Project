package com.mekong.workshop.service;

import com.mekong.workshop.dto.SalesDeliveryPage;
import com.mekong.workshop.dto.SalesDeliverySyncRunResponse;
import com.mekong.workshop.dto.SalesDeliverySyncStatusResponse;
import com.mekong.workshop.dto.WorkshopDeliveryResponse;
import com.mekong.workshop.exception.BusinessException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.locks.ReentrantLock;

@Service
public class SalesDeliverySyncService {
    private static final String INCREMENTAL = "INCREMENTAL";
    private static final String FULL_RECONCILE = "FULL_RECONCILE";
    private static final String SINGLE = "SINGLE";

    private final SalesDeliveryClient salesDeliveryClient;
    private final SalesDeliverySyncPersistenceService persistenceService;
    private final boolean enabled;
    private final int lookbackMinutes;
    private final int pageSize;
    private final ReentrantLock syncLock = new ReentrantLock();

    public SalesDeliverySyncService(
            SalesDeliveryClient salesDeliveryClient,
            SalesDeliverySyncPersistenceService persistenceService,
            @Value("${workshop.sales.sync.enabled:false}") boolean enabled,
            @Value("${workshop.sales.sync.lookback-minutes:60}") int lookbackMinutes,
            @Value("${workshop.sales.sync.page-size:50}") int pageSize) {
        if (lookbackMinutes < 0 || pageSize < 1 || pageSize > 100) {
            throw new IllegalArgumentException("Sales sync lookback must be non-negative and page size must be 1..100.");
        }
        this.salesDeliveryClient = salesDeliveryClient;
        this.persistenceService = persistenceService;
        this.enabled = enabled;
        this.lookbackMinutes = lookbackMinutes;
        this.pageSize = pageSize;
    }

    public SalesDeliverySyncRunResponse syncIncremental() {
        acquireLock();
        try {
            requireEnabled();
            persistenceService.beginRun(INCREMENTAL);
            List<SalesDeliveryPage> pages = new ArrayList<>();
            int fetched = 0;
            try {
                OffsetDateTime checkpoint = persistenceService.checkpointUpdatedAt().orElse(null);
                OffsetDateTime updatedFrom = checkpoint == null
                        ? null : checkpoint.minusMinutes(lookbackMinutes);
                fetchAllPages(pages, updatedFrom, null);
                fetched = countFetched(pages);
                for (SalesDeliveryPage page : pages) {
                    persistenceService.persistPage(page.data(), INCREMENTAL, true);
                }
                persistenceService.finishRun(INCREMENTAL, false);
                return persistenceService.lastRun(INCREMENTAL);
            } catch (RuntimeException exception) {
                persistenceService.recordFailure(INCREMENTAL, Math.max(fetched, countFetched(pages)),
                        errorCode(exception));
                throw exception;
            }
        } finally {
            syncLock.unlock();
        }
    }

    public SalesDeliverySyncRunResponse reconcileAll() {
        acquireLock();
        try {
            requireEnabled();
            persistenceService.beginRun(FULL_RECONCILE);
            List<SalesDeliveryPage> pages = new ArrayList<>();
            int fetched = 0;
            try {
                fetchAllPages(pages, null, null);
                fetched = countFetched(pages);
                for (SalesDeliveryPage page : pages) {
                    persistenceService.persistPage(page.data(), FULL_RECONCILE, false);
                }
                persistenceService.finishRun(FULL_RECONCILE, true);
                return persistenceService.lastRun(FULL_RECONCILE);
            } catch (RuntimeException exception) {
                persistenceService.recordFailure(FULL_RECONCILE, Math.max(fetched, countFetched(pages)),
                        errorCode(exception));
                throw exception;
            }
        } finally {
            syncLock.unlock();
        }
    }

    public SalesDeliverySyncRunResponse syncOne(UUID handoverId) {
        acquireLock();
        try {
            requireEnabled();
            persistenceService.beginRun(SINGLE);
            try {
                WorkshopDeliveryResponse delivery = salesDeliveryClient.getDelivery(handoverId);
                if (delivery == null || !handoverId.equals(delivery.handoverId())) {
                    throw new BusinessException(HttpStatus.BAD_GATEWAY,
                            "SALES_RESPONSE_INVALID", "Sales delivery source returned a different handover.");
                }
                persistenceService.persistPage(List.of(delivery), SINGLE, false);
                persistenceService.finishRun(SINGLE, false);
                return persistenceService.lastRun(SINGLE);
            } catch (RuntimeException exception) {
                persistenceService.recordFailure(SINGLE, 0, errorCode(exception));
                throw exception;
            }
        } finally {
            syncLock.unlock();
        }
    }

    public SalesDeliverySyncStatusResponse status() {
        return persistenceService.status();
    }

    private void fetchAllPages(
            List<SalesDeliveryPage> pages, OffsetDateTime updatedFrom, OffsetDateTime updatedTo) {
        for (int pageNumber = 1; ; pageNumber++) {
            SalesDeliveryPage page = salesDeliveryClient.getDeliveries(
                    pageNumber, pageSize, updatedFrom, updatedTo, null);
            if (page == null || page.data() == null || page.meta() == null
                    || page.meta().page() != pageNumber || page.meta().pageSize() != pageSize
                    || page.meta().total() < 0 || page.meta().totalPages() < 0
                    || !page.data().isEmpty() && page.meta().totalPages() < pageNumber) {
                throw new BusinessException(HttpStatus.BAD_GATEWAY,
                        "SALES_RESPONSE_INVALID", "Sales delivery source returned invalid pagination metadata.");
            }
            if (page.data().isEmpty()) {
                break;
            }
            pages.add(page);
            if (pageNumber >= page.meta().totalPages()) {
                break;
            }
            if (pageNumber == Integer.MAX_VALUE) {
                throw new BusinessException(HttpStatus.BAD_GATEWAY,
                        "SALES_RESPONSE_INVALID", "Sales delivery source returned invalid pagination metadata.");
            }
        }
    }

    private int countFetched(List<SalesDeliveryPage> pages) {
        return pages.stream().mapToInt(page -> page.data().size()).sum();
    }

    private void acquireLock() {
        if (!syncLock.tryLock()) {
            throw new BusinessException(HttpStatus.CONFLICT, "SALES_SYNC_ALREADY_RUNNING",
                    "Another Sales delivery synchronization is already running.");
        }
    }

    private void requireEnabled() {
        if (!enabled) {
            throw new BusinessException(HttpStatus.SERVICE_UNAVAILABLE, "SALES_SYNC_DISABLED",
                    "Sales delivery synchronization is disabled by configuration.");
        }
    }

    private String errorCode(RuntimeException exception) {
        if (exception instanceof BusinessException businessException) {
            return businessException.getCode();
        }
        return "SALES_SYNC_FAILED";
    }
}
