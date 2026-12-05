package com.mekong.sales.client;

import com.mekong.sales.config.SalesSecurityProperties;
import java.util.UUID;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.server.ResponseStatusException;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.test.web.client.MockRestServiceServer;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.*;
import static org.springframework.test.web.client.response.MockRestResponseCreators.*;
import org.springframework.http.MediaType;
import org.springframework.web.client.RestClient;

class IdentitySalesStaffDirectoryClientTest {
    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void devDirectoryAndValidationUseTheSameExplicitFixturesWithoutIdentity() {
        var http = mock(RestClient.class);
        UUID staff = UUID.randomUUID();
        var client = new IdentitySalesStaffDirectoryClient(http,
                new SalesSecurityProperties(true, null, null, null, null), List.of(staff));

        assertThat(client.findActiveSalesStaff()).extracting(item -> item.id()).containsExactly(staff);
        assertThat(client.isActiveSalesStaff(staff)).isTrue();
        assertThat(client.isActiveSalesStaff(UUID.randomUUID())).isFalse();
        assertThat(client.isActiveSalesStaff(null)).isFalse();
        verifyNoInteractions(http);
    }

    @Test
    void jwtModeStillRequiresIdentityLookupAuthentication() {
        var client = new IdentitySalesStaffDirectoryClient(mock(RestClient.class),
                new SalesSecurityProperties(false, null, null, null, null), List.of(UUID.randomUUID()));

        assertThatThrownBy(() -> client.isActiveSalesStaff(UUID.randomUUID()))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("bearer access token");
    }

    @Test
    void jwtModeQueriesIdentityEvenWhenDevFixturesAreConfigured() {
        UUID active = UUID.randomUUID(), devOnly = UUID.randomUUID();
        var builder = RestClient.builder().baseUrl("http://identity.example");
        var server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo("http://identity.example/api/v1/auth/internal/sales-staff"))
                .andExpect(header("Authorization", "Bearer test-jwt"))
                .andRespond(withSuccess("{\"data\":[{\"id\":\"" + active + "\",\"name\":\"Active staff\"}]}", MediaType.APPLICATION_JSON));
        var client = new IdentitySalesStaffDirectoryClient(builder.build(),
                new SalesSecurityProperties(false, null, null, null, null), List.of(devOnly));
        SecurityContextHolder.getContext().setAuthentication(new JwtAuthenticationToken(
                Jwt.withTokenValue("test-jwt").header("alg", "RS256").subject("actor").build()));
        assertThat(client.findActiveSalesStaff()).extracting(item -> item.id()).containsExactly(active);
        server.verify();
    }
}
