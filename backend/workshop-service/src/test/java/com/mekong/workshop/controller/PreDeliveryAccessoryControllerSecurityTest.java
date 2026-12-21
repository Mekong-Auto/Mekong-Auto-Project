package com.mekong.workshop.controller;

import com.mekong.workshop.dto.WorkshopSummarySnapshot;
import com.mekong.workshop.service.PreDeliveryAccessoryService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = PreDeliveryAccessoryController.class)
@Import(com.mekong.workshop.config.SecurityConfig.class)
@TestPropertySource(properties = "workshop.cors.allowed-origins=http://localhost:5173")
class PreDeliveryAccessoryControllerSecurityTest {
    private static final UUID REQUEST_ID = UUID.fromString("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
    private static final UUID OWNER_STAFF_ID = UUID.fromString("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaac");

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private PreDeliveryAccessoryService service;

    @Test
    void salesRolesCanUseOnlyTheThreeSalesFacingAccessoryRoutes() throws Exception {
        when(service.get(REQUEST_ID)).thenReturn(snapshot());
        when(service.get(REQUEST_ID, OWNER_STAFF_ID)).thenReturn(snapshot());
        when(service.put(eq(REQUEST_ID), any(), any()))
                .thenReturn(new PreDeliveryAccessoryService.PutResult(snapshot(), false));
        when(service.put(eq(REQUEST_ID), any(), any(), eq(OWNER_STAFF_ID)))
                .thenReturn(new PreDeliveryAccessoryService.PutResult(snapshot(), false));
        when(service.cancel(eq(REQUEST_ID), any(), any())).thenReturn(snapshot());
        when(service.cancel(eq(REQUEST_ID), any(), any(), eq(OWNER_STAFF_ID))).thenReturn(snapshot());

        // CAR_SALES_STAFF must pass UUID subject and is scoped to ownerSalesStaffId
        mockMvc.perform(get("/api/v1/services/pre-delivery-accessories/" + REQUEST_ID)
                        .with(user(OWNER_STAFF_ID.toString()).roles("CAR_SALES_STAFF")))
                .andExpect(status().isOk());
        mockMvc.perform(put("/api/v1/services/pre-delivery-accessories/" + REQUEST_ID)
                        .with(user(OWNER_STAFF_ID.toString()).roles("CAR_SALES_STAFF"))
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validPutPayload()))
                .andExpect(status().isAccepted());
        mockMvc.perform(post("/api/v1/services/pre-delivery-accessories/" + REQUEST_ID + "/cancel")
                        .with(user(OWNER_STAFF_ID.toString()).roles("CAR_SALES_STAFF"))
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"requestVersion\":1,\"reason\":\"cancel\"}"))
                .andExpect(status().isOk());

        // SALES_MANAGER bypasses ownerSalesStaffId restriction
        mockMvc.perform(get("/api/v1/services/pre-delivery-accessories/" + REQUEST_ID)
                        .with(user("sales.manager").roles("SALES_MANAGER")))
                .andExpect(status().isOk());
        mockMvc.perform(put("/api/v1/services/pre-delivery-accessories/" + REQUEST_ID)
                        .with(user("sales.manager").roles("SALES_MANAGER"))
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validPutPayload()))
                .andExpect(status().isAccepted());
        mockMvc.perform(post("/api/v1/services/pre-delivery-accessories/" + REQUEST_ID + "/cancel")
                        .with(user("sales.manager").roles("SALES_MANAGER"))
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"requestVersion\":1,\"reason\":\"cancel\"}"))
                .andExpect(status().isOk());

        verify(service).get(REQUEST_ID, OWNER_STAFF_ID);
        verify(service).put(eq(REQUEST_ID), any(), any(), eq(OWNER_STAFF_ID));
        verify(service).cancel(eq(REQUEST_ID), any(), any(), eq(OWNER_STAFF_ID));
        verify(service).get(REQUEST_ID);
        verify(service).put(eq(REQUEST_ID), any(), any());
        verify(service).cancel(eq(REQUEST_ID), any(), any());
    }

    @Test
    void carSalesStaffWithoutUuidSubjectIsForbidden() throws Exception {
        mockMvc.perform(get("/api/v1/services/pre-delivery-accessories/" + REQUEST_ID)
                        .with(user("sales.staff01").roles("CAR_SALES_STAFF")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("SALES_STAFF_ID_INVALID"));
        mockMvc.perform(put("/api/v1/services/pre-delivery-accessories/" + REQUEST_ID)
                        .with(user("sales.staff01").roles("CAR_SALES_STAFF"))
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validPutPayload()))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("SALES_STAFF_ID_INVALID"));
        mockMvc.perform(post("/api/v1/services/pre-delivery-accessories/" + REQUEST_ID + "/cancel")
                        .with(user("sales.staff01").roles("CAR_SALES_STAFF"))
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"requestVersion\":1,\"reason\":\"cancel\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("SALES_STAFF_ID_INVALID"));
        verifyNoInteractions(service);
    }

    @Test
    void salesRolesAreForbiddenFromWorkshopAndInternalAccessoryRoutes() throws Exception {
        List<String> protectedPaths = List.of(
                "/api/v1/services/job-cards/" + REQUEST_ID,
                "/api/v1/services/receptions",
                "/api/v1/services/warranty-claims",
                "/api/v1/services/admin/service-bays",
                "/api/v1/services/pre-delivery-accessories/" + REQUEST_ID + "/evaluate-pricing",
                "/api/v1/services/pre-delivery-accessories/" + REQUEST_ID + "/confirm",
                "/api/v1/services/pre-delivery-accessories/" + REQUEST_ID + "/request-revision",
                "/api/v1/services/pre-delivery-accessories/" + REQUEST_ID + "/reject",
                "/api/v1/services/pre-delivery-accessories/" + REQUEST_ID + "/sync-execution",
                "/api/v1/services/pre-delivery-accessories/" + REQUEST_ID + "/reconcile-cancellation",
                "/api/v1/services/pre-delivery-accessories/" + REQUEST_ID + "/schedule-or-shortage");

        for (String role : List.of("CAR_SALES_STAFF", "SALES_MANAGER")) {
            for (String path : protectedPaths) {
                mockMvc.perform(get(path).with(user(OWNER_STAFF_ID.toString()).roles(role)))
                        .andExpect(status().isForbidden());
                mockMvc.perform(post(path).with(user(OWNER_STAFF_ID.toString()).roles(role))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{}"))
                        .andExpect(status().isForbidden());
            }
        }
        mockMvc.perform(get("/api/v1/services/pre-delivery-accessories/" + REQUEST_ID)
                        .with(user(OWNER_STAFF_ID.toString()).roles("CUSTOMER")))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/v1/services/pre-delivery-accessories/" + REQUEST_ID + "/schedule-or-shortage")
                        .with(user(OWNER_STAFF_ID.toString()).roles("CUSTOMER"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"shortageItems\":[]}"))
                .andExpect(status().isForbidden());
        verifyNoInteractions(service);
    }

    @Test
    void workshopRolesCanReadSummaryAndUseInternalLifecycle() throws Exception {
        when(service.get(REQUEST_ID)).thenReturn(snapshot());
        when(service.evaluatePricing(REQUEST_ID)).thenReturn(snapshot());
        when(service.reconcileCancellation(REQUEST_ID)).thenReturn(snapshot());
        when(service.updateScheduleOrShortage(eq(REQUEST_ID), any())).thenReturn(snapshot());
        for (String role : List.of("SERVICE_ADVISOR", "FOREMAN_QC", "SYSTEM_ADMIN", "GENERAL_MANAGER",
                "ADMIN", "MANAGER", "GM", "SERVICE_MANAGER")) {
            mockMvc.perform(get("/api/v1/services/pre-delivery-accessories/" + REQUEST_ID)
                            .with(user("workshop").roles(role)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.confirmation.shortageItems").isArray())
                    .andExpect(jsonPath("$.confirmation.shortageItems").isEmpty());
            mockMvc.perform(post("/api/v1/services/pre-delivery-accessories/" + REQUEST_ID + "/evaluate-pricing")
                            .with(user("workshop").roles(role)))
                    .andExpect(status().isOk());
            mockMvc.perform(post("/api/v1/services/pre-delivery-accessories/" + REQUEST_ID + "/reconcile-cancellation")
                            .with(user("workshop").roles(role)))
                    .andExpect(status().isOk());
            mockMvc.perform(post("/api/v1/services/pre-delivery-accessories/" + REQUEST_ID + "/schedule-or-shortage")
                            .with(user("workshop").roles(role))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"scheduleChangeReason\":\"Dời lịch lắp\",\"shortageItems\":[]}"))
                    .andExpect(status().isOk());
        }
    }

    @Test
    void scheduleOrShortageRejectsInvalidShortageItemWithBadRequest() throws Exception {
        mockMvc.perform(post("/api/v1/services/pre-delivery-accessories/" + REQUEST_ID + "/schedule-or-shortage")
                        .with(user("workshop").roles("SERVICE_ADVISOR"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"shortageItems\":[{\"partNumber\":\"\",\"partName\":\"Phim\",\"missingQuantity\":0}]}"))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(service);
    }

    private WorkshopSummarySnapshot snapshot() {
        return new WorkshopSummarySnapshot(REQUEST_ID, 1, REQUEST_ID, "VIN", 1, "sha256:hash",
                new WorkshopSummarySnapshot.ConfirmationSummary(
                        "PENDING_REVIEW", null, null, null, null, null, null, null, null, null),
                new WorkshopSummarySnapshot.SourcedPricingSummary(null, null, "VND", null, null, null, null, null),
                "NOT_STARTED", false, "PENDING", null, null, null, null, null, null, null);
    }

    private String validPutPayload() {
        return "{\"requestVersion\":1,\"contractId\":\"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa\","
                + "\"salesCustomerId\":\"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab\","
                + "\"ownerSalesStaffId\":\"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaac\","
                + "\"vin\":\"VIN123\",\"vehicleModelId\":1,\"vehicleVariantId\":2,"
                + "\"agreementReference\":\"AGR-1\",\"agreementMetadata\":{},"
                + "\"workItemsHash\":\"sha256:hash\",\"items\":[{"
                + "\"salesItemId\":\"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaad\","
                + "\"partNumber\":\"PT-1\",\"quantityRequested\":1,"
                + "\"mandatoryBeforeHandover\":true}]}";
    }
}
