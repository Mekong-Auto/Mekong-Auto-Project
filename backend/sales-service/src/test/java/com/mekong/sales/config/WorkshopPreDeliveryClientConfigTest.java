package com.mekong.sales.config;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.mekong.sales.client.WorkshopCancelAccessoryPayload;
import com.mekong.sales.client.WorkshopPreDeliveryClient;
import com.mekong.sales.client.WorkshopPutAccessoryPayload;
import com.mekong.sales.exception.PreDeliveryAccessoryException;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class WorkshopPreDeliveryClientConfigTest {

    @Test
    void defaultsToUnavailableClientThatFailsClosedWith503() {
        var config = new WorkshopPreDeliveryClientConfig();
        WorkshopPreDeliveryClient client = config.workshopPreDeliveryClient(
                new WorkshopPreDeliveryProperties(false, ""));

        UUID id = UUID.randomUUID();
        UUID opId = UUID.randomUUID();
        var putPayload = new WorkshopPutAccessoryPayload(
                1, id, id, id, "RL4BZ3CDX00000001", 1, 1, null,
                "PLHD-1", Map.of(), "sha256:abc", List.of());

        assertThatThrownBy(() -> client.putRequest(id, opId, putPayload))
                .isInstanceOf(PreDeliveryAccessoryException.class)
                .satisfies(ex -> {
                    var pde = (PreDeliveryAccessoryException) ex;
                    org.assertj.core.api.Assertions.assertThat(pde.getStatus()).isEqualTo(503);
                    org.assertj.core.api.Assertions.assertThat(pde.getCode())
                            .isEqualTo("WORKSHOP_SERVICE_UNAVAILABLE");
                });

        assertThatThrownBy(() -> client.getSummary(id))
                .isInstanceOf(PreDeliveryAccessoryException.class)
                .satisfies(ex -> {
                    var pde = (PreDeliveryAccessoryException) ex;
                    org.assertj.core.api.Assertions.assertThat(pde.getStatus()).isEqualTo(503);
                    org.assertj.core.api.Assertions.assertThat(pde.getCode())
                            .isEqualTo("WORKSHOP_SERVICE_UNAVAILABLE");
                });

        assertThatThrownBy(() -> client.requestCancel(id, opId, new WorkshopCancelAccessoryPayload(1, "cancel")))
                .isInstanceOf(PreDeliveryAccessoryException.class)
                .satisfies(ex -> {
                    var pde = (PreDeliveryAccessoryException) ex;
                    org.assertj.core.api.Assertions.assertThat(pde.getStatus()).isEqualTo(503);
                    org.assertj.core.api.Assertions.assertThat(pde.getCode())
                            .isEqualTo("WORKSHOP_SERVICE_UNAVAILABLE");
                });
    }
}
