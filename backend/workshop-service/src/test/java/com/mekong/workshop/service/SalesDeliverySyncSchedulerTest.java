package com.mekong.workshop.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.mekong.workshop.config.WorkshopSchedulingConfig;
import com.mekong.workshop.dto.SalesDeliveryPage;
import com.mekong.workshop.dto.SalesDeliverySyncRunResponse;
import com.mekong.workshop.exception.BusinessException;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.time.OffsetDateTime;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class SalesDeliverySyncSchedulerTest {

    private final ApplicationContextRunner contextRunner = new ApplicationContextRunner()
            .withUserConfiguration(WorkshopSchedulingConfig.class, SalesDeliverySyncScheduler.class)
            .withBean(SalesDeliverySyncService.class, () -> mock(SalesDeliverySyncService.class));

    @Test
    void schedulerBeanIsDisabledByDefaultAndEnabledWhenPropertyIsTrue() {
        contextRunner.run(context -> {
            assertThat(context).doesNotHaveBean(SalesDeliverySyncScheduler.class);
            assertThat(context).doesNotHaveBean(WorkshopSchedulingConfig.class);
        });

        contextRunner
                .withPropertyValues("workshop.sales.sync.scheduled-enabled=true")
                .run(context -> {
                    assertThat(context).hasSingleBean(SalesDeliverySyncScheduler.class);
                    assertThat(context).hasSingleBean(WorkshopSchedulingConfig.class);
                });
    }

    @Test
    void skipsWhenScheduledOrSyncDisabledOrServiceTokenMissing() {
        SalesDeliverySyncService syncService = mock(SalesDeliverySyncService.class);

        new SalesDeliverySyncScheduler(syncService, true, false, "jwt-token").pollDeliveredVehicles();
        new SalesDeliverySyncScheduler(syncService, false, true, "jwt-token").pollDeliveredVehicles();
        new SalesDeliverySyncScheduler(syncService, true, true, "   ").pollDeliveredVehicles();

        verifyNoInteractions(syncService);
    }

    @Test
    void runsIncrementalSyncWhenEnabledWithServiceToken() {
        SalesDeliverySyncService syncService = mock(SalesDeliverySyncService.class);
        when(syncService.syncIncremental()).thenReturn(new SalesDeliverySyncRunResponse(
                "INCREMENTAL", 2, 1, 1, 0, 0, OffsetDateTime.now(), null));

        SalesDeliverySyncScheduler scheduler =
                new SalesDeliverySyncScheduler(syncService, true, true, "service-jwt-token");
        scheduler.pollDeliveredVehicles();

        verify(syncService).syncIncremental();
    }

    @Test
    void swallowsSyncErrorsGracefullyWithoutCrashingScheduler() {
        SalesDeliverySyncService syncService = mock(SalesDeliverySyncService.class);
        when(syncService.syncIncremental())
                .thenThrow(new BusinessException(HttpStatus.CONFLICT, "SALES_SYNC_ALREADY_RUNNING", "busy"))
                .thenThrow(new BusinessException(HttpStatus.UNAUTHORIZED, "SALES_UNAUTHORIZED", "unauth"))
                .thenThrow(new IllegalStateException("network glitch"));

        SalesDeliverySyncScheduler scheduler =
                new SalesDeliverySyncScheduler(syncService, true, true, "service-jwt-token");

        assertDoesNotThrow(scheduler::pollDeliveredVehicles);
        assertDoesNotThrow(scheduler::pollDeliveredVehicles);
        assertDoesNotThrow(scheduler::pollDeliveredVehicles);
    }

    @Test
    void restSalesDeliveryClientUsesServiceTokenWhenNoHttpRequestContextExists() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://sales.test");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        ObjectMapper mapper = new ObjectMapper().registerModule(new JavaTimeModule());
        RestSalesDeliveryClient client = new RestSalesDeliveryClient(builder.build(), mapper, "bg-sync-jwt");

        server.expect(requestTo("http://sales.test/api/v1/sales/integrations/workshop/deliveries?page=1&pageSize=50"))
                .andExpect(method(HttpMethod.GET))
                .andExpect(header(HttpHeaders.AUTHORIZATION, "Bearer bg-sync-jwt"))
                .andRespond(withSuccess("""
                        {"data":[],"meta":{"page":1,"pageSize":50,"total":0,"totalPages":0}}
                        """, MediaType.APPLICATION_JSON));

        SalesDeliveryPage page = client.getDeliveries(1, 50, null, null, null);
        assertEquals(0, page.data().size());
        server.verify();
    }
}
