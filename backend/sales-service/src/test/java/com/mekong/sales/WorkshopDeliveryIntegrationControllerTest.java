package com.mekong.sales;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.mekong.sales.controller.WorkshopDeliveryIntegrationController;
import com.mekong.sales.dto.response.ApiResponse;
import com.mekong.sales.dto.response.PaginationMeta;
import com.mekong.sales.dto.response.WorkshopDeliveryResponse;
import com.mekong.sales.exception.GlobalExceptionHandler;
import com.mekong.sales.exception.HandoverException;
import com.mekong.sales.security.ApiAccessDeniedHandler;
import com.mekong.sales.security.ApiAuthenticationEntryPoint;
import com.mekong.sales.security.DevAuthenticationFilter;
import com.mekong.sales.security.SecurityConfig;
import com.mekong.sales.service.WorkshopDeliverySourceService;
import com.nimbusds.jose.JOSEObjectType;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Date;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(WorkshopDeliveryIntegrationController.class)
@Import({
        SecurityConfig.class,
        ApiAccessDeniedHandler.class,
        ApiAuthenticationEntryPoint.class,
        GlobalExceptionHandler.class
})
@TestPropertySource(properties = "sales.security.dev-auth-enabled=false")
class WorkshopDeliveryIntegrationControllerTest {

    private static final String BASE = "/api/v1/sales/integrations/workshop/deliveries";
    private static final UUID USER_ID = UUID.fromString("11111111-1111-4111-8111-111111111106");
    private static final UUID HANDOVER_ID = UUID.fromString("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
    private static final UUID CONTRACT_ID = UUID.fromString("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
    private static final UUID CUSTOMER_ID = UUID.fromString("cccccccc-cccc-4ccc-8ccc-cccccccccccc");
    private static final String ISSUER = "https://identity.test.example";
    private static final RSAKey KEY;
    private static final HttpServer JWKS;

    static {
        try {
            KEY = new RSAKeyGenerator(2048).keyID("test-key").generate();
            JWKS = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            JWKS.createContext("/jwks", exchange -> {
                byte[] body = new JWKSet(KEY.toPublicJWK()).toString().getBytes(StandardCharsets.UTF_8);
                exchange.getResponseHeaders().add("Content-Type", "application/json");
                exchange.sendResponseHeaders(200, body.length);
                try (var output = exchange.getResponseBody()) {
                    output.write(body);
                }
            });
            JWKS.start();
        } catch (Exception ex) {
            throw new ExceptionInInitializerError(ex);
        }
    }

    @DynamicPropertySource
    static void jwtProperties(DynamicPropertyRegistry registry) {
        registry.add("sales.security.issuer", () -> ISSUER);
        registry.add("sales.security.audience", () -> "sales-test");
        registry.add("sales.security.jwk-set-uri", () -> "http://127.0.0.1:" + JWKS.getAddress().getPort() + "/jwks");
        registry.add("sales.security.roles-claim", () -> "roles");
    }

    @AfterAll
    static void stopJwks() {
        JWKS.stop(0);
    }

    @Autowired
    private MockMvc mvc;

    @Autowired
    private com.fasterxml.jackson.databind.ObjectMapper objectMapper;

    @MockitoBean
    private WorkshopDeliverySourceService service;

    @Test
    void allowsOnlyWorkshopRolesAndBlocksAllOtherRolesAndOtherSalesEndpoints() throws Exception {
        WorkshopDeliveryResponse item = sampleResponse(
                null,
                null,
                new WorkshopDeliveryResponse.VehicleInfo(
                        8, "VELOZ-CROSS", "Toyota Veloz Cross", 32, "Veloz Cross CVT"));
        when(service.listCompleted(any())).thenReturn(
                new ApiResponse<>(List.of(item), null, new PaginationMeta(1, 20, 1L, 1)));
        when(service.getCompleted(HANDOVER_ID)).thenReturn(item);

        for (String role : List.of("ROLE_SERVICE_ADVISOR", "ROLE_FOREMAN_QC")) {
            String token = sign(List.of(role));
            mvc.perform(get(BASE).header("Authorization", "Bearer " + token))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data[0].handoverId").value(HANDOVER_ID.toString()))
                    .andExpect(jsonPath("$.data[0].contractBuyer.salesCustomerId").value(CUSTOMER_ID.toString()))
                    .andExpect(jsonPath("$.data[0].contractBuyer.identityUserId").isEmpty())
                    .andExpect(jsonPath("$.data[0].contractBuyer.fullName").value("Nguyen Van A"))
                    .andExpect(jsonPath("$.data[0].contractBuyer.phone").value("0901234567"))
                    .andExpect(jsonPath("$.data[0].contractBuyer.identityNumber").doesNotExist())
                    .andExpect(jsonPath("$.data[0].contractBuyer.email").doesNotExist())
                    .andExpect(jsonPath("$.data[0].contractBuyer.address").doesNotExist())
                    .andExpect(jsonPath("$.data[0].licensePlate").isEmpty())
                    .andExpect(jsonPath("$.data[0].vehicleInfo.modelCode").value("VELOZ-CROSS"))
                    .andExpect(jsonPath("$.data[0].ownershipStatus").value("BUYER_AT_HANDOVER_ONLY"))
                    .andExpect(jsonPath("$.data[0].warrantyPolicyStatus").value("NOT_AVAILABLE_IN_SALES"))
                    .andExpect(jsonPath("$.data[0].identityNumber").doesNotExist())
                    .andExpect(jsonPath("$.data[0].email").doesNotExist())
                    .andExpect(jsonPath("$.data[0].address").doesNotExist())
                    .andExpect(jsonPath("$.data[0].totalPrice").doesNotExist())
                    .andExpect(jsonPath("$.data[0].customerSignatureUrl").doesNotExist())
                    .andExpect(jsonPath("$.data[0].checklistResult").doesNotExist())
                    .andExpect(jsonPath("$.data[0].currentOwner").doesNotExist());

            mvc.perform(get(BASE + "/" + HANDOVER_ID).header("Authorization", "Bearer " + token))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.handoverId").value(HANDOVER_ID.toString()))
                    .andExpect(jsonPath("$.data.contractBuyer.fullName").value("Nguyen Van A"))
                    .andExpect(jsonPath("$.data.contractBuyer.phone").value("0901234567"))
                    .andExpect(jsonPath("$.data.vehicleInfo.modelCode").value("VELOZ-CROSS"));

            // Workshop roles must NOT gain access to other Sales endpoints
            mvc.perform(get("/api/v1/sales/contracts/" + CONTRACT_ID).header("Authorization", "Bearer " + token))
                    .andExpect(status().isForbidden());
            mvc.perform(get("/api/v1/sales/vehicle-handovers/" + HANDOVER_ID).header("Authorization", "Bearer " + token))
                    .andExpect(status().isForbidden());
        }

        for (String deniedRole : List.of(
                "ROLE_CAR_SALES_STAFF", "ROLE_SALES_MANAGER", "ROLE_GENERAL_MANAGER",
                "ROLE_SYSTEM_ADMIN", "ROLE_FINANCE_CASHIER", "ROLE_CUSTOMER")) {
            String token = sign(List.of(deniedRole));
            mvc.perform(get(BASE).header("Authorization", "Bearer " + token))
                    .andExpect(status().isForbidden());
            mvc.perform(get(BASE + "/" + HANDOVER_ID).header("Authorization", "Bearer " + token))
                    .andExpect(status().isForbidden());
        }

        mvc.perform(get(BASE)).andExpect(status().isUnauthorized());
        mvc.perform(get(BASE + "/" + HANDOVER_ID)).andExpect(status().isUnauthorized());
    }

    @Test
    void validatesListParametersUuidAndNotFound() throws Exception {
        String token = sign(List.of("ROLE_SERVICE_ADVISOR"));

        mvc.perform(get(BASE + "/not-a-uuid").header("Authorization", "Bearer " + token))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_REQUEST"));

        mvc.perform(get(BASE + "?page=0").header("Authorization", "Bearer " + token))
                .andExpect(status().isBadRequest());
        mvc.perform(get(BASE + "?pageSize=101").header("Authorization", "Bearer " + token))
                .andExpect(status().isBadRequest());
        mvc.perform(get(BASE + "?vin=INVALID").header("Authorization", "Bearer " + token))
                .andExpect(status().isBadRequest());
        mvc.perform(get(BASE + "?updatedFrom=2026-12-17T00:00:00").header("Authorization", "Bearer " + token))
                .andExpect(status().isBadRequest());
        mvc.perform(get(BASE + "?updatedFrom=2026-12-17T10:00:00Z&updatedTo=2026-12-17T10:00:00Z")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isBadRequest());

        when(service.getCompleted(HANDOVER_ID))
                .thenThrow(new HandoverException(404, "HANDOVER_NOT_FOUND"));
        mvc.perform(get(BASE + "/" + HANDOVER_ID).header("Authorization", "Bearer " + token))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("HANDOVER_NOT_FOUND"));

        when(service.listCompleted(any())).thenReturn(
                new ApiResponse<>(List.of(), null, new PaginationMeta(1, 20, 0L, 0)));
        mvc.perform(get(BASE + "?updatedFrom=2026-12-17T00:00:00Z&updatedTo=2026-12-17T10:00:00Z")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());
        verify(service).listCompleted(any());
    }

    @Test
    void returns503WhenVehicleCatalogOrModelCodeIsUnavailable() throws Exception {
        String token = sign(List.of("ROLE_SERVICE_ADVISOR"));
        when(service.listCompleted(any()))
                .thenThrow(new HandoverException(503, "VEHICLE_SERVICE_UNAVAILABLE"));
        when(service.getCompleted(HANDOVER_ID))
                .thenThrow(new HandoverException(503, "VEHICLE_SERVICE_UNAVAILABLE"));

        mvc.perform(get(BASE).header("Authorization", "Bearer " + token))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("VEHICLE_SERVICE_UNAVAILABLE"));

        mvc.perform(get(BASE + "/" + HANDOVER_ID).header("Authorization", "Bearer " + token))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("VEHICLE_SERVICE_UNAVAILABLE"));
    }

    @Test
    void devAuthenticationFilterRejectsWorkshopRoles() throws Exception {
        var filter = new DevAuthenticationFilter(new ApiAuthenticationEntryPoint(objectMapper));
        for (String role : List.of("SERVICE_ADVISOR", "FOREMAN_QC")) {
            var request = new MockHttpServletRequest("GET", BASE);
            request.addHeader("X-Dev-User-Id", USER_ID.toString());
            request.addHeader("X-Dev-Role", role);
            var response = new MockHttpServletResponse();
            filter.doFilter(request, response, new MockFilterChain());
            org.assertj.core.api.Assertions.assertThat(response.getStatus()).isEqualTo(401);
        }
    }

    private static WorkshopDeliveryResponse sampleResponse(
            UUID identityUserId,
            String licensePlate,
            WorkshopDeliveryResponse.VehicleInfo vehicleInfo) {
        OffsetDateTime now = OffsetDateTime.of(2026, 12, 17, 3, 0, 0, 0, ZoneOffset.UTC);
        return new WorkshopDeliveryResponse(
                HANDOVER_ID,
                CONTRACT_ID,
                "COMPLETED",
                "RL4BZ3CDX00000001",
                now.minusHours(1),
                12,
                now,
                new WorkshopDeliveryResponse.ContractBuyer(
                        CUSTOMER_ID, identityUserId, "Nguyen Van A", "0901234567"),
                licensePlate,
                vehicleInfo,
                WorkshopDeliveryResponse.OWNERSHIP_STATUS_BUYER_AT_HANDOVER_ONLY,
                WorkshopDeliveryResponse.WARRANTY_POLICY_STATUS_NOT_AVAILABLE_IN_SALES);
    }

    private static String sign(List<String> roles) throws Exception {
        JWTClaimsSet claims = new JWTClaimsSet.Builder()
                .subject(USER_ID.toString())
                .issuer(ISSUER)
                .audience("sales-test")
                .expirationTime(Date.from(Instant.now().plusSeconds(300)))
                .claim("roles", roles)
                .build();
        SignedJWT jwt = new SignedJWT(
                new JWSHeader.Builder(JWSAlgorithm.RS256).keyID("test-key").type(JOSEObjectType.JWT).build(),
                claims);
        jwt.sign(new RSASSASigner(KEY));
        return jwt.serialize();
    }
}
