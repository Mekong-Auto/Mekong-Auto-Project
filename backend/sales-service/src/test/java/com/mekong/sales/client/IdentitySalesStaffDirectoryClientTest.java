package com.mekong.sales.client;

import com.mekong.sales.config.SalesSecurityProperties;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.server.ResponseStatusException;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import org.springframework.web.client.RestClient;

class IdentitySalesStaffDirectoryClientTest {
    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void devAuthSkipsIdentityLookupForAssigneeValidationOnly() {
        var client = new IdentitySalesStaffDirectoryClient(mock(RestClient.class),
                new SalesSecurityProperties(true, null, null, null, null));

        assertThat(client.isActiveSalesStaff(UUID.randomUUID())).isTrue();
        assertThatThrownBy(client::findActiveSalesStaff)
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("bearer access token");
    }

    @Test
    void jwtModeStillRequiresIdentityLookupAuthentication() {
        var client = new IdentitySalesStaffDirectoryClient(mock(RestClient.class),
                new SalesSecurityProperties(false, null, null, null, null));

        assertThatThrownBy(() -> client.isActiveSalesStaff(UUID.randomUUID()))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("bearer access token");
    }
}
