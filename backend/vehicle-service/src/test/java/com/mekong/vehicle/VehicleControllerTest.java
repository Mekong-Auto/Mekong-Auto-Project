package com.mekong.vehicle;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.mekong.vehicle.client.VehicleSalesStatus;
import com.mekong.vehicle.controller.VehicleController;
import com.mekong.vehicle.controller.VehicleAcquisitionCostController;
import com.mekong.vehicle.entity.PdiResult;
import com.mekong.vehicle.entity.PdiStatus;
import com.mekong.vehicle.entity.VehicleInventoryStatus;
import com.mekong.vehicle.exception.GlobalExceptionHandler;
import com.mekong.vehicle.security.ApiAccessDeniedHandler;
import com.mekong.vehicle.security.ApiAuthenticationEntryPoint;
import com.mekong.vehicle.security.CurrentActorProvider;
import com.mekong.vehicle.security.SecurityConfig;
import com.mekong.vehicle.service.PdiInspectionService;
import com.mekong.vehicle.service.PdiInspectionService.PdiInspectionSummary;
import com.mekong.vehicle.service.PdiInspectionService.PdiVinResult;
import com.mekong.vehicle.service.PdiInspectionService.RecordPdiCommand;
import com.mekong.vehicle.service.VehicleCatalogQueryService;
import com.mekong.vehicle.service.VehicleInventoryService;
import com.mekong.vehicle.service.VehicleInventoryService.InventoryDetail;
import com.mekong.vehicle.service.VehicleAcquisitionCostService;
import com.mekong.vehicle.service.VehicleAcquisitionCostService.AcquisitionCost;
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
import java.math.BigDecimal;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Date;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest({VehicleController.class, VehicleAcquisitionCostController.class})
@Import({
        SecurityConfig.class,
        ApiAccessDeniedHandler.class,
        ApiAuthenticationEntryPoint.class,
        GlobalExceptionHandler.class,
        CurrentActorProvider.class
})
@TestPropertySource(properties = {
        "vehicle.security.dev-auth-enabled=false"
})
class VehicleControllerTest {

    private static final String BASE = "/api/v1/vehicles";
    private static final String VIN = "MR0BA8CD4N0239739";
    private static final UUID WAREHOUSE_USER = UUID.fromString("11111111-1111-4111-8111-111111111109");
    private static final UUID OTHER_USER = UUID.fromString("11111111-1111-4111-8111-111111111104");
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
        registry.add("vehicle.security.issuer", () -> ISSUER);
        registry.add("vehicle.security.audience", () -> "mekong-3s");
        registry.add("vehicle.security.jwk-set-uri", () -> "http://127.0.0.1:" + JWKS.getAddress().getPort() + "/jwks");
        registry.add("vehicle.security.roles-claim", () -> "roles");
    }

    @AfterAll
    static void stopJwks() {
        JWKS.stop(0);
    }

    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private VehicleInventoryService inventoryService;

    @MockitoBean
    private PdiInspectionService pdiService;

    @MockitoBean
    private VehicleCatalogQueryService catalogQueryService;

    @MockitoBean
    private VehicleAcquisitionCostService acquisitionCosts;

    @Test
    void onlyFinanceCashierCanReadOrRecordActualAcquisitionCost() throws Exception {
        String url = BASE + "/inventory/" + VIN + "/acquisition-cost";
        String body = """
                {"costBeforeVat":740000000.00,"purchaseReference":"BUY-1"}
                """;
        String staffToken = sign(OTHER_USER, List.of("ROLE_CAR_SALES_STAFF"));
        mvc.perform(get(url).header("Authorization", "Bearer " + staffToken)).andExpect(status().isForbidden());
        mvc.perform(put(url).header("Authorization", "Bearer " + staffToken)
                        .contentType("application/json").content(body)).andExpect(status().isForbidden());
        verifyNoInteractions(acquisitionCosts);

        var amount = new BigDecimal("740000000.00");
        var cost = new AcquisitionCost(VIN, amount, "BUY-1", OTHER_USER, OffsetDateTime.now(ZoneOffset.UTC));
        when(acquisitionCosts.record(VIN, amount, "BUY-1", OTHER_USER)).thenReturn(cost);
        when(acquisitionCosts.find(VIN)).thenReturn(cost);
        String cashier = sign(OTHER_USER, List.of("ROLE_FINANCE_CASHIER"));
        mvc.perform(put(url).header("Authorization", "Bearer " + cashier)
                        .contentType("application/json").content(body))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.costBeforeVat").value(740000000));
        mvc.perform(get(url).header("Authorization", "Bearer " + cashier))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.purchaseReference").value("BUY-1"));
    }

    @Test
    void rejectsMissingTokenAndWrongRoleAndSelfAssignedInspector() throws Exception {
        // 1. Missing token -> 401
        mvc.perform(get(BASE + "/catalog/models")).andExpect(status().isUnauthorized());
        mvc.perform(post(BASE + "/pdi-inspections")
                        .contentType("application/json")
                        .content("{}"))
                .andExpect(status().isUnauthorized());

        // 2. Wrong role for write (CAR_SALES_STAFF, SYSTEM_ADMIN, GENERAL_MANAGER) -> 403
        for (String role : List.of("ROLE_CAR_SALES_STAFF", "ROLE_SYSTEM_ADMIN", "ROLE_GENERAL_MANAGER")) {
            String token = sign(OTHER_USER, List.of(role));
            mvc.perform(post(BASE + "/pdi-inspections")
                            .header("Authorization", "Bearer " + token)
                            .contentType("application/json")
                            .content("""
                                    {
                                      "vin":"MR0BA8CD4N0239739",
                                      "pdiType":"PRE_DELIVERY_PDI",
                                      "overallResult":"FAILED",
                                      "checklistData":{"exterior":"PASSED","battery":"FAILED"},
                                      "notes":"Weak battery"
                                    }
                                    """))
                    .andExpect(status().isForbidden());

            mvc.perform(patch(BASE + "/" + VIN + "/status")
                            .header("Authorization", "Bearer " + token)
                            .contentType("application/json")
                            .content("{\"targetStatus\":\"IN_WAREHOUSE\"}"))
                    .andExpect(status().isForbidden());
        }

        // 3. Payload attempting to self-assign inspectedBy -> 400
        String whToken = sign(WAREHOUSE_USER, List.of("ROLE_VEHICLE_WAREHOUSE"));
        mvc.perform(post(BASE + "/pdi-inspections")
                        .header("Authorization", "Bearer " + whToken)
                        .contentType("application/json")
                        .content("""
                                {
                                  "vin":"MR0BA8CD4N0239739",
                                  "pdiType":"PRE_DELIVERY_PDI",
                                  "inspectedBy":"11111111-1111-4111-8111-111111111199",
                                  "overallResult":"PASSED"
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_REQUEST"));
    }

    @Test
    void rejectsNonPreDeliveryOrMissingPdiTypeBeforeCallingServiceOnBothEndpoints() throws Exception {
        String whToken = sign(WAREHOUSE_USER, List.of("ROLE_VEHICLE_WAREHOUSE"));

        for (String payload : List.of(
                """
                {"vin":"MR0BA8CD4N0239739","pdiType":"INBOUND_PDI","overallResult":"PASSED"}
                """,
                """
                {"vin":"MR0BA8CD4N0239739","pdiType":"OTHER_PDI","overallResult":"PASSED"}
                """,
                """
                {"vin":"MR0BA8CD4N0239739","overallResult":"PASSED"}
                """,
                """
                {"vin":"MR0BA8CD4N0239739","pdiType":"   ","overallResult":"PASSED"}
                """)) {
            mvc.perform(post(BASE + "/pdi-inspections")
                            .header("Authorization", "Bearer " + whToken)
                            .contentType("application/json")
                            .content(payload))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("INVALID_PDI_REQUEST"));

            mvc.perform(post(BASE + "/" + VIN + "/pdi-inspections")
                            .header("Authorization", "Bearer " + whToken)
                            .contentType("application/json")
                            .content(payload))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("INVALID_PDI_REQUEST"));
        }

        verifyNoInteractions(pdiService);
    }

    @Test
    void financeCashierCanReadInventoryOnlyAndIsDeniedOnOtherReadAndWriteEndpoints() throws Exception {
        when(catalogQueryService.listInventory()).thenReturn(List.of(
                new VehicleCatalogQueryService.InventoryItemSummary(
                        VIN, 4, "Toyota Camry", 13, "Camry HEV", "White", "IN_WAREHOUSE", "PASSED", "Kho A",
                        VehicleSalesStatus.HELD)));

        String cashierToken = sign(OTHER_USER, List.of("ROLE_FINANCE_CASHIER"));
        mvc.perform(get(BASE + "/inventory").header("Authorization", "Bearer " + cashierToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].vin").value(VIN))
                .andExpect(jsonPath("$.data[0].salesStatus").value("HELD"));

        mvc.perform(get(BASE + "/catalog/models").header("Authorization", "Bearer " + cashierToken))
                .andExpect(status().isForbidden());
        mvc.perform(get(BASE + "/" + VIN).header("Authorization", "Bearer " + cashierToken))
                .andExpect(status().isForbidden());

        mvc.perform(post(BASE + "/pdi-inspections")
                        .header("Authorization", "Bearer " + cashierToken)
                        .contentType("application/json")
                        .content("""
                                {"vin":"MR0BA8CD4N0239739","pdiType":"PRE_DELIVERY_PDI","overallResult":"PASSED"}
                                """))
                .andExpect(status().isForbidden());
        mvc.perform(post(BASE + "/" + VIN + "/pdi-inspections")
                        .header("Authorization", "Bearer " + cashierToken)
                        .contentType("application/json")
                        .content("""
                                {"pdiType":"PRE_DELIVERY_PDI","overallResult":"PASSED"}
                                """))
                .andExpect(status().isForbidden());
        mvc.perform(patch(BASE + "/" + VIN + "/status")
                        .header("Authorization", "Bearer " + cashierToken)
                        .contentType("application/json")
                        .content("{\"targetStatus\":\"IN_WAREHOUSE\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void supportsTcRbac071PayloadWithInspectorDerivedFromJwtSub() throws Exception {
        String whToken = sign(WAREHOUSE_USER, List.of("ROLE_VEHICLE_WAREHOUSE"));
        when(pdiService.recordPdi(eq(VIN), any())).thenReturn(new PdiInspectionSummary(
                UUID.randomUUID(), VIN, WAREHOUSE_USER,
                OffsetDateTime.of(2026, 12, 18, 9, 0, 0, 0, ZoneOffset.UTC),
                null, true, true, true, null, PdiResult.FAILED, "Weak battery", true,
                PdiStatus.FAILED, OffsetDateTime.of(2026, 12, 18, 9, 0, 0, 0, ZoneOffset.UTC)));

        mvc.perform(post(BASE + "/pdi-inspections")
                        .header("Authorization", "Bearer " + whToken)
                        .contentType("application/json")
                        .content("""
                                {
                                  "vin":"MR0BA8CD4N0239739",
                                  "pdiType":"PRE_DELIVERY_PDI",
                                  "overallResult":"FAILED",
                                  "checklistData":{"exterior":"PASSED","battery":"FAILED"},
                                  "notes":"Weak battery"
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.vin").value(VIN))
                .andExpect(jsonPath("$.data.inspectedBy").value(WAREHOUSE_USER.toString()))
                .andExpect(jsonPath("$.data.result").value("FAILED"));

        var captor = ArgumentCaptor.forClass(RecordPdiCommand.class);
        verify(pdiService).recordPdi(eq(VIN), captor.capture());
        org.assertj.core.api.Assertions.assertThat(captor.getValue().inspectedBy()).isEqualTo(WAREHOUSE_USER);
        org.assertj.core.api.Assertions.assertThat(captor.getValue().result()).isEqualTo(PdiResult.FAILED);
    }

    @Test
    void allowsReadEndpointsForSalesAndWorkshopAndWarehouseRoles() throws Exception {
        when(catalogQueryService.listModels()).thenReturn(List.of(
                new VehicleCatalogQueryService.CatalogModelSummary(8, "VELOZ-CROSS", "Toyota Veloz Cross", "MPV", "Toyota")));
        when(catalogQueryService.listVariantsByModelId(8)).thenReturn(List.of(
                new VehicleCatalogQueryService.CatalogVariantSummary(32, 8, "Veloz Cross CVT", new BigDecimal("638000000.00"))));
        when(catalogQueryService.findVariantById(32)).thenReturn(Optional.of(
                new VehicleCatalogQueryService.VariantDetail(
                        32, 8, "Veloz Cross CVT", "Toyota Veloz Cross", "VELOZ-CROSS", new BigDecimal("638000000.00"))));
        when(catalogQueryService.findDisplayByVins(any())).thenReturn(Map.of(
                VIN, new VehicleCatalogQueryService.VinDisplaySummary(
                        VIN, 8, "VELOZ-CROSS", "Toyota Veloz Cross", 32, "Veloz Cross CVT")));
        when(inventoryService.getByVin(VIN)).thenReturn(new InventoryDetail(
                VIN, 4, "CAMRY", "Toyota Camry", 13, "Camry HEV", null, "ENG-1", "White",
                VehicleInventoryStatus.IN_WAREHOUSE, "Kho A", PdiStatus.PASSED, WAREHOUSE_USER,
                OffsetDateTime.now(ZoneOffset.UTC), null, null, OffsetDateTime.now(ZoneOffset.UTC)));

        for (String role : List.of(
                "ROLE_CAR_SALES_STAFF", "ROLE_SALES_MANAGER", "ROLE_GENERAL_MANAGER",
                "ROLE_VEHICLE_WAREHOUSE", "ROLE_SERVICE_ADVISOR", "ROLE_FOREMAN_QC")) {
            String token = sign(OTHER_USER, List.of(role));
            mvc.perform(get(BASE + "/catalog/models").header("Authorization", "Bearer " + token))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data[0].modelCode").value("VELOZ-CROSS"));
            mvc.perform(get(BASE + "/catalog/models/8/variants").header("Authorization", "Bearer " + token))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data[0].name").value("Veloz Cross CVT"));
            mvc.perform(get(BASE + "/catalog/variants/32").header("Authorization", "Bearer " + token))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.modelCode").value("VELOZ-CROSS"));
            mvc.perform(get(BASE + "/" + VIN).header("Authorization", "Bearer " + token))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.pdiStatus").value("PASSED"))
                    .andExpect(jsonPath("$.data.salesStatus").value("UNKNOWN"));
            mvc.perform(post(BASE + "/batch-lookup")
                            .header("Authorization", "Bearer " + token)
                            .contentType("application/json")
                            .content("{\"vins\":[\"" + VIN + "\"]}"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data." + VIN + ".modelCode").value("VELOZ-CROSS"));
        }
    }

    @Test
    void generalManagerCanReadCatalogInventoryVinAndPdiDistinguishingStatusesButIsDeniedAllWrites() throws Exception {
        String gmToken = sign(OTHER_USER, List.of("ROLE_GENERAL_MANAGER"));

        when(catalogQueryService.listModels()).thenReturn(List.of(
                new VehicleCatalogQueryService.CatalogModelSummary(8, "VELOZ-CROSS", "Toyota Veloz Cross", "MPV", "Toyota")));
        when(catalogQueryService.listVariantsByModelId(8)).thenReturn(List.of(
                new VehicleCatalogQueryService.CatalogVariantSummary(32, 8, "Veloz Cross CVT", new BigDecimal("638000000.00"))));
        when(catalogQueryService.findVariantById(32)).thenReturn(Optional.of(
                new VehicleCatalogQueryService.VariantDetail(
                        32, 8, "Veloz Cross CVT", "Toyota Veloz Cross", "VELOZ-CROSS", new BigDecimal("638000000.00"))));
        when(catalogQueryService.listInventory()).thenReturn(List.of(
                new VehicleCatalogQueryService.InventoryItemSummary(
                        VIN, 8, "Toyota Veloz Cross", 32, "Veloz Cross CVT", "White", "IN_WAREHOUSE", "PENDING", "Kho A")));
        when(inventoryService.getByVin(VIN)).thenReturn(new InventoryDetail(
                VIN, 8, "VELOZ-CROSS", "Toyota Veloz Cross", 32, "Veloz Cross CVT", null, "ENG-1", "White",
                VehicleInventoryStatus.IN_WAREHOUSE, "Kho A", PdiStatus.PENDING, WAREHOUSE_USER,
                OffsetDateTime.now(ZoneOffset.UTC), null, null, OffsetDateTime.now(ZoneOffset.UTC)));
        when(pdiService.getPdiByVin(VIN)).thenReturn(new PdiVinResult(
                VIN,
                VehicleInventoryStatus.IN_WAREHOUSE,
                PdiStatus.PASSED,
                WAREHOUSE_USER,
                OffsetDateTime.of(2026, 12, 18, 10, 0, 0, 0, ZoneOffset.UTC),
                List.of(new PdiInspectionSummary(
                        UUID.randomUUID(), VIN, WAREHOUSE_USER,
                        OffsetDateTime.of(2026, 12, 18, 10, 0, 0, 0, ZoneOffset.UTC),
                        null, true, true, true, null, PdiResult.PASSED, "OK", true,
                        PdiStatus.PASSED, OffsetDateTime.of(2026, 12, 18, 10, 0, 0, 0, ZoneOffset.UTC)))));

        mvc.perform(get(BASE + "/catalog/models").header("Authorization", "Bearer " + gmToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].modelCode").value("VELOZ-CROSS"));
        mvc.perform(get(BASE + "/catalog/models/8/variants").header("Authorization", "Bearer " + gmToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].name").value("Veloz Cross CVT"));
        mvc.perform(get(BASE + "/catalog/variants/32").header("Authorization", "Bearer " + gmToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.variantId").value(32));
        mvc.perform(get(BASE + "/inventory").header("Authorization", "Bearer " + gmToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].status").value("IN_WAREHOUSE"))
                .andExpect(jsonPath("$.data[0].pdiStatus").value("PENDING"));
        mvc.perform(get(BASE + "/" + VIN).header("Authorization", "Bearer " + gmToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("IN_WAREHOUSE"))
                .andExpect(jsonPath("$.data.pdiStatus").value("PENDING"));
        mvc.perform(get(BASE + "/" + VIN + "/pdi-inspections").header("Authorization", "Bearer " + gmToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.inventoryStatus").value("IN_WAREHOUSE"))
                .andExpect(jsonPath("$.data.currentPdiStatus").value("PASSED"))
                .andExpect(jsonPath("$.data.history[0].result").value("PASSED"));

        mvc.perform(post(BASE + "/shipments").header("Authorization", "Bearer " + gmToken)
                        .contentType("application/json").content("{\"shipmentCode\":\"SHP-01\"}"))
                .andExpect(status().isForbidden());
        mvc.perform(post(BASE + "/inventory").header("Authorization", "Bearer " + gmToken)
                        .contentType("application/json").content("{\"vin\":\"" + VIN + "\",\"variantId\":32}"))
                .andExpect(status().isForbidden());
        mvc.perform(patch(BASE + "/" + VIN + "/location").header("Authorization", "Bearer " + gmToken)
                        .contentType("application/json").content("{\"location\":\"Kho B\"}"))
                .andExpect(status().isForbidden());
        mvc.perform(patch(BASE + "/" + VIN + "/status").header("Authorization", "Bearer " + gmToken)
                        .contentType("application/json").content("{\"status\":\"HOLD\"}"))
                .andExpect(status().isForbidden());
        mvc.perform(post(BASE + "/pdi-inspections").header("Authorization", "Bearer " + gmToken)
                        .contentType("application/json")
                        .content("{\"vin\":\"" + VIN + "\",\"pdiType\":\"PRE_DELIVERY_PDI\",\"overallResult\":\"PASSED\"}"))
                .andExpect(status().isForbidden());
        mvc.perform(post(BASE + "/" + VIN + "/pdi-inspections").header("Authorization", "Bearer " + gmToken)
                        .contentType("application/json")
                        .content("{\"pdiType\":\"PRE_DELIVERY_PDI\",\"overallResult\":\"PASSED\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void inventorySummaryIsGeneralManagerOnlyAndReturnsAllZeroGroupsWhenNoMatch() throws Exception {
        Map<VehicleInventoryStatus, Long> invMap = new EnumMap<>(VehicleInventoryStatus.class);
        for (VehicleInventoryStatus s : VehicleInventoryStatus.values()) {
            invMap.put(s, 0L);
        }
        Map<PdiStatus, Long> pdiMap = new EnumMap<>(PdiStatus.class);
        for (PdiStatus p : PdiStatus.values()) {
            pdiMap.put(p, 0L);
        }
        when(catalogQueryService.summarizeInventory(8, 99)).thenReturn(
                new VehicleCatalogQueryService.InventorySummary(8, 99, "VIN", 0L, invMap, pdiMap));

        mvc.perform(get(BASE + "/inventory/summary")).andExpect(status().isUnauthorized());

        for (String role : List.of(
                "ROLE_VEHICLE_WAREHOUSE", "ROLE_CAR_SALES_STAFF", "ROLE_SALES_MANAGER",
                "ROLE_FINANCE_CASHIER", "ROLE_SERVICE_ADVISOR", "ROLE_FOREMAN_QC", "ROLE_SYSTEM_ADMIN")) {
            mvc.perform(get(BASE + "/inventory/summary")
                            .header("Authorization", "Bearer " + sign(OTHER_USER, List.of(role))))
                    .andExpect(status().isForbidden());
        }

        String gmToken = sign(OTHER_USER, List.of("ROLE_GENERAL_MANAGER"));
        mvc.perform(get(BASE + "/inventory/summary")
                        .param("modelId", "8")
                        .param("variantId", "99")
                        .header("Authorization", "Bearer " + gmToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.unit").value("VIN"))
                .andExpect(jsonPath("$.data.totalVins").value(0))
                .andExpect(jsonPath("$.data.byInventoryStatus.IN_WAREHOUSE").value(0))
                .andExpect(jsonPath("$.data.byInventoryStatus.DELIVERED").value(0))
                .andExpect(jsonPath("$.data.byPdiStatus.PENDING").value(0))
                .andExpect(jsonPath("$.data.byPdiStatus.FAILED").value(0));
    }

    private static String sign(UUID subject, List<String> roles) throws Exception {
        JWTClaimsSet claims = new JWTClaimsSet.Builder()
                .subject(subject.toString())
                .issuer(ISSUER)
                .audience("mekong-3s")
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
