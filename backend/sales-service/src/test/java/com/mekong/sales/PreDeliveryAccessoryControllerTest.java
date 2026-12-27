package com.mekong.sales;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.mekong.sales.controller.PreDeliveryAccessoryController;
import com.mekong.sales.dto.response.PreDeliveryAccessoryResponse;
import com.mekong.sales.dto.response.PreDeliverySourceSnapshotResponse;
import com.mekong.sales.exception.GlobalExceptionHandler;
import com.mekong.sales.exception.PreDeliveryAccessoryException;
import com.mekong.sales.security.ApiAccessDeniedHandler;
import com.mekong.sales.security.ApiAuthenticationEntryPoint;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.security.SecurityConfig;
import com.mekong.sales.service.PreDeliveryAccessoryService;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(PreDeliveryAccessoryController.class)
@Import({
        SecurityConfig.class,
        ApiAccessDeniedHandler.class,
        ApiAuthenticationEntryPoint.class,
        GlobalExceptionHandler.class
})
@ActiveProfiles("dev")
@TestPropertySource(properties = "sales.security.dev-auth-enabled=true")
class PreDeliveryAccessoryControllerTest {

    private static final UUID CONTRACT_ID = UUID.fromString("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
    private static final UUID REQUEST_ID = UUID.fromString("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
    private static final UUID CUSTOMER_ID = UUID.fromString("cccccccc-cccc-4ccc-8ccc-cccccccccccc");
    private static final UUID STAFF_ID = UUID.fromString("11111111-1111-4111-8111-111111111104");
    private static final UUID ITEM_ID = UUID.fromString("dddddddd-dddd-4ddd-8ddd-dddddddddddd");

    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private PreDeliveryAccessoryService service;

    @Test
    void roleMatrixAcrossSalesEndpointsAndDevHeaderRejectionForWorkshopRoles() throws Exception {
        when(service.create(eq(CONTRACT_ID), any())).thenReturn(sampleResponse(0L));
        when(service.listByContract(CONTRACT_ID)).thenReturn(List.of(sampleResponse(0L)));
        when(service.get(REQUEST_ID)).thenReturn(sampleResponse(0L));
        when(service.patch(eq(REQUEST_ID), eq(0L), any())).thenReturn(sampleResponse(1L));
        when(service.submit(REQUEST_ID, "op-1")).thenReturn(sampleResponse(1L));
        when(service.sync(REQUEST_ID)).thenReturn(sampleResponse(1L));
        when(service.cancel(eq(REQUEST_ID), eq("op-2"), any())).thenReturn(sampleResponse(1L));
        when(service.getSourceSnapshot(REQUEST_ID, null)).thenReturn(sampleSourceSnapshot());

        String createBody = """
                {
                  "agreementReference":"PLHD-2026-0001",
                  "items":[{"partNumber":"ACC-CAM-001","quantityRequested":1,"mandatoryBeforeHandover":true}]
                }
                """;

        for (String role : CurrentActor.ALLOWED_ROLES) {
            boolean write = role.equals("CAR_SALES_STAFF") || role.equals("SALES_MANAGER");
            boolean read = write || role.equals("GENERAL_MANAGER");

            mvc.perform(post("/api/v1/sales/contracts/" + CONTRACT_ID + "/accessory-installations")
                            .headers(devHeaders(role))
                            .contentType("application/json")
                            .content(createBody))
                    .andExpect(status().is(write ? 201 : 403));

            mvc.perform(get("/api/v1/sales/contracts/" + CONTRACT_ID + "/accessory-installations")
                            .headers(devHeaders(role)))
                    .andExpect(status().is(read ? 200 : 403));

            mvc.perform(get("/api/v1/sales/accessory-installations/" + REQUEST_ID)
                            .headers(devHeaders(role)))
                    .andExpect(status().is(read ? 200 : 403));

            mvc.perform(patch("/api/v1/sales/accessory-installations/" + REQUEST_ID + "?expectedRevision=0")
                            .headers(devHeaders(role))
                            .contentType("application/json")
                            .content("{\"notes\":\"updated\"}"))
                    .andExpect(status().is(write ? 200 : 403))
                    .andExpect(write ? jsonPath("$.data.revision").value(1) : status().isForbidden());

            mvc.perform(post("/api/v1/sales/accessory-installations/" + REQUEST_ID + "/submit")
                            .headers(devHeaders(role))
                            .header("Idempotency-Key", "op-1"))
                    .andExpect(status().is(write ? 200 : 403));

            mvc.perform(post("/api/v1/sales/accessory-installations/" + REQUEST_ID + "/sync")
                            .headers(devHeaders(role)))
                    .andExpect(status().is(write ? 200 : 403));

            mvc.perform(post("/api/v1/sales/accessory-installations/" + REQUEST_ID + "/cancel")
                            .headers(devHeaders(role))
                            .header("Idempotency-Key", "op-2")
                            .contentType("application/json")
                            .content("{\"reason\":\"cancel\"}"))
                    .andExpect(status().is(write ? 200 : 403));

            // Source-snapshot must NOT allow GENERAL_MANAGER or SYSTEM_ADMIN
            mvc.perform(get("/api/v1/sales/pre-delivery-accessories/" + REQUEST_ID + "/source-snapshot")
                            .headers(devHeaders(role)))
                    .andExpect(status().is(write ? 200 : 403));
        }

        // Dev headers MUST NOT fake Workshop roles
        mvc.perform(get("/api/v1/sales/pre-delivery-accessories/" + REQUEST_ID + "/source-snapshot")
                        .headers(devHeaders("SERVICE_ADVISOR")))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/sales/pre-delivery-accessories/" + REQUEST_ID + "/source-snapshot")
                        .headers(devHeaders("FOREMAN_QC")))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void validatesExpectedRevisionIdempotencyKeyAndRequestVersion() throws Exception {
        mvc.perform(patch("/api/v1/sales/accessory-installations/" + REQUEST_ID)
                        .headers(devHeaders("CAR_SALES_STAFF"))
                        .contentType("application/json")
                        .content("{\"notes\":\"x\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("EXPECTED_REVISION_REQUIRED"));

        mvc.perform(patch("/api/v1/sales/accessory-installations/" + REQUEST_ID + "?expectedRevision=abc")
                        .headers(devHeaders("CAR_SALES_STAFF"))
                        .contentType("application/json")
                        .content("{\"notes\":\"x\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("EXPECTED_REVISION_INVALID"));

        when(service.patch(eq(REQUEST_ID), eq(0L), any()))
                .thenThrow(new PreDeliveryAccessoryException(409, "PRE_DELIVERY_ACCESSORY_REVISION_CONFLICT"));
        mvc.perform(patch("/api/v1/sales/accessory-installations/" + REQUEST_ID + "?expectedRevision=0")
                        .headers(devHeaders("CAR_SALES_STAFF"))
                        .contentType("application/json")
                        .content("{\"notes\":\"x\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PRE_DELIVERY_ACCESSORY_REVISION_CONFLICT"));

        mvc.perform(post("/api/v1/sales/accessory-installations/" + REQUEST_ID + "/submit")
                        .headers(devHeaders("CAR_SALES_STAFF")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("IDEMPOTENCY_KEY_REQUIRED"));

        mvc.perform(post("/api/v1/sales/accessory-installations/" + REQUEST_ID + "/cancel")
                        .headers(devHeaders("CAR_SALES_STAFF"))
                        .header("Idempotency-Key", "   "))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("IDEMPOTENCY_KEY_REQUIRED"));

        mvc.perform(get("/api/v1/sales/pre-delivery-accessories/" + REQUEST_ID + "/source-snapshot?requestVersion=0")
                        .headers(devHeaders("SALES_MANAGER")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_REQUEST_VERSION"));

        when(service.getSourceSnapshot(REQUEST_ID, 2)).thenReturn(sampleSourceSnapshot());
        mvc.perform(get("/api/v1/sales/pre-delivery-accessories/" + REQUEST_ID + "/source-snapshot?requestVersion=2")
                        .headers(devHeaders("SALES_MANAGER")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.salesRequestId").value(REQUEST_ID.toString()))
                .andExpect(jsonPath("$.data.paidAmount").doesNotExist())
                .andExpect(jsonPath("$.data.totalPrice").doesNotExist())
                .andExpect(jsonPath("$.data.customerSignatureUrl").doesNotExist())
                .andExpect(jsonPath("$.data.licenseImageUrl").doesNotExist());
        verify(service).getSourceSnapshot(REQUEST_ID, 2);
    }

    @Test
    void sourceSnapshotRejectsNonOwnerStaffWhenServiceDeniesAccess() throws Exception {
        when(service.getSourceSnapshot(REQUEST_ID, null))
                .thenThrow(new org.springframework.security.access.AccessDeniedException(
                        "Accessory request belongs to another sales staff member"));

        mvc.perform(get("/api/v1/sales/pre-delivery-accessories/" + REQUEST_ID + "/source-snapshot")
                        .headers(devHeaders("CAR_SALES_STAFF")))
                .andExpect(status().isForbidden());
    }

    @Test
    void returns503WhenWorkshopServiceUnavailable() throws Exception {
        when(service.submit(REQUEST_ID, "op-503"))
                .thenThrow(new PreDeliveryAccessoryException(503, "WORKSHOP_SERVICE_UNAVAILABLE"));

        mvc.perform(post("/api/v1/sales/accessory-installations/" + REQUEST_ID + "/submit")
                        .headers(devHeaders("CAR_SALES_STAFF"))
                        .header("Idempotency-Key", "op-503"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("WORKSHOP_SERVICE_UNAVAILABLE"));
    }

    private static HttpHeaders devHeaders(String role) {
        HttpHeaders headers = new HttpHeaders();
        headers.add("X-Dev-User-Id", STAFF_ID.toString());
        headers.add("X-Dev-Role", role);
        return headers;
    }

    private static PreDeliveryAccessoryResponse sampleResponse(long revision) {
        OffsetDateTime now = OffsetDateTime.of(2026, 12, 17, 1, 0, 0, 0, ZoneOffset.UTC);
        return new PreDeliveryAccessoryResponse(
                REQUEST_ID,
                CONTRACT_ID,
                CUSTOMER_ID,
                STAFF_ID,
                "RL4BZ3CDX00000001",
                1,
                1,
                1,
                revision,
                "sha256:8efc38174160751765b4bdec7b941b09ec3d24dc4c76df2bddefcd8b64e1cea2",
                "DRAFT",
                null,
                null,
                now.plusDays(2),
                "PLHD-2026-0001",
                Map.of("documentType", "ADDENDUM"),
                "notes",
                0L,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                false,
                now,
                now,
                List.of(new PreDeliveryAccessoryResponse.Item(
                        ITEM_ID, "ACC-CAM-001", "Dashcam", 1, true, null)));
    }

    private static PreDeliverySourceSnapshotResponse sampleSourceSnapshot() {
        return new PreDeliverySourceSnapshotResponse(
                REQUEST_ID,
                2,
                CONTRACT_ID,
                CUSTOMER_ID,
                STAFF_ID,
                "RL4BZ3CDX00000001",
                1,
                1,
                OffsetDateTime.of(2026, 12, 19, 10, 0, 0, 0, ZoneOffset.UTC),
                "PLHD-2026-0001",
                Map.of("documentType", "ADDENDUM"),
                "SUBMITTED",
                null,
                "sha256:8efc38174160751765b4bdec7b941b09ec3d24dc4c76df2bddefcd8b64e1cea2",
                List.of(new PreDeliverySourceSnapshotResponse.SourceItem(
                        ITEM_ID, "ACC-CAM-001", "Dashcam", 1, true)));
    }
}
