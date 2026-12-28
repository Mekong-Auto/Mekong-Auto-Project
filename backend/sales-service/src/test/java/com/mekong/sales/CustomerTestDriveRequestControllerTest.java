package com.mekong.sales;

import com.mekong.sales.config.SalesFeatureWebConfig;
import com.mekong.sales.controller.CustomerMyTestDriveRequestController;
import com.mekong.sales.controller.SalesTestDriveRequestController;
import com.mekong.sales.dto.response.ApiResponse;
import com.mekong.sales.dto.response.PaginationMeta;
import com.mekong.sales.entity.CustomerTestDriveRequestStatus;
import com.mekong.sales.entity.TestDriveStatus;
import com.mekong.sales.exception.CustomerTestDriveRequestException;
import com.mekong.sales.security.ApiAccessDeniedHandler;
import com.mekong.sales.security.ApiAuthenticationEntryPoint;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.security.SecurityConfig;
import com.mekong.sales.service.CustomerTestDriveRequestService;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = {
        CustomerMyTestDriveRequestController.class,
        SalesTestDriveRequestController.class
}, properties = {
        "sales.security.dev-auth-enabled=true",
        "sales.features.test-drives-enabled=true"
})
@Import({SecurityConfig.class, SalesFeatureWebConfig.class, ApiAuthenticationEntryPoint.class, ApiAccessDeniedHandler.class})
@ActiveProfiles("dev")
class CustomerTestDriveRequestControllerTest {
    private static final String CUSTOMER_BASE = "/api/v1/sales/me/test-drive-requests";
    private static final String SALES_BASE = "/api/v1/sales/test-drive-requests";
    private static final UUID USER_ID = UUID.fromString("11111111-1111-4111-8111-111111111201");
    private static final UUID STAFF_ID = UUID.fromString("11111111-1111-4111-8111-111111111104");
    private static final UUID REQUEST_ID = UUID.fromString("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1");
    private static final UUID APPOINTMENT_ID = UUID.fromString("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1");
    private static final UUID LEAD_ID = UUID.fromString("cccccccc-cccc-4ccc-8ccc-ccccccccccc1");
    private static final OffsetDateTime START_UTC = OffsetDateTime.of(2026, 12, 30, 1, 0, 0, 0, ZoneOffset.UTC);
    private static final OffsetDateTime END_UTC = OffsetDateTime.of(2026, 12, 30, 1, 30, 0, 0, ZoneOffset.UTC);

    @Autowired
    MockMvc mvc;

    @MockitoBean
    CustomerTestDriveRequestService service;

    @Test
    void rejectsAnonymousRequestsWith401() throws Exception {
        mvc.perform(post(CUSTOMER_BASE).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isUnauthorized());
        mvc.perform(get(CUSTOMER_BASE)).andExpect(status().isUnauthorized());
        mvc.perform(get(CUSTOMER_BASE + "/" + REQUEST_ID)).andExpect(status().isUnauthorized());
        mvc.perform(post(CUSTOMER_BASE + "/" + REQUEST_ID + "/cancel")).andExpect(status().isUnauthorized());

        mvc.perform(get(SALES_BASE)).andExpect(status().isUnauthorized());
        mvc.perform(get(SALES_BASE + "/" + REQUEST_ID)).andExpect(status().isUnauthorized());
        mvc.perform(patch(SALES_BASE + "/" + REQUEST_ID + "/assignment").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isUnauthorized());
        mvc.perform(post(SALES_BASE + "/" + REQUEST_ID + "/confirm").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isUnauthorized());
        mvc.perform(post(SALES_BASE + "/" + REQUEST_ID + "/reject").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isUnauthorized());

        verifyNoInteractions(service);
    }

    @Test
    void enforcesRoleMatrixForCustomerAndSalesEndpoints() throws Exception {
        when(service.createForCustomer(any(), any())).thenReturn(samplePending(null));
        when(service.listForCustomer(any(), anyInt(), anyInt()))
                .thenReturn(new ApiResponse<>(List.of(), null, new PaginationMeta(1, 20, 0, 0)));
        when(service.getForCustomer(REQUEST_ID)).thenReturn(samplePending(null));
        when(service.cancelForCustomer(eq(REQUEST_ID), any())).thenReturn(sampleCancelled());

        when(service.listForSales(any(), any(), anyBoolean(), anyInt(), anyInt()))
                .thenReturn(new ApiResponse<>(List.of(), null, new PaginationMeta(1, 20, 0, 0)));
        when(service.getForSales(REQUEST_ID)).thenReturn(samplePending(STAFF_ID));
        when(service.assign(REQUEST_ID, STAFF_ID)).thenReturn(samplePending(STAFF_ID));
        when(service.confirm(eq(REQUEST_ID), any())).thenReturn(sampleConfirmed());
        when(service.reject(eq(REQUEST_ID), any())).thenReturn(sampleRejected());

        for (String role : CurrentActor.ALLOWED_ROLES) {
            int customerStatus = "CUSTOMER".equals(role) ? 200 : 403;
            int customerCreateStatus = "CUSTOMER".equals(role) ? 201 : 403;
            mvc.perform(auth(post(CUSTOMER_BASE)
                            .header("Idempotency-Key", "idem-" + role)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(validCreateJson("08:00 \u2013 08:30")), role))
                    .andExpect(status().is(customerCreateStatus));
            mvc.perform(auth(get(CUSTOMER_BASE), role)).andExpect(status().is(customerStatus));
            mvc.perform(auth(get(CUSTOMER_BASE + "/" + REQUEST_ID), role)).andExpect(status().is(customerStatus));
            mvc.perform(auth(post(CUSTOMER_BASE + "/" + REQUEST_ID + "/cancel")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"reason\":\"Thay doi lich\"}"), role))
                    .andExpect(status().is(customerStatus));

            int salesStatus = ("CAR_SALES_STAFF".equals(role) || "SALES_MANAGER".equals(role)) ? 200 : 403;
            int managerStatus = "SALES_MANAGER".equals(role) ? 200 : 403;
            mvc.perform(auth(get(SALES_BASE), role)).andExpect(status().is(salesStatus));
            mvc.perform(auth(get(SALES_BASE + "/" + REQUEST_ID), role)).andExpect(status().is(salesStatus));
            mvc.perform(auth(patch(SALES_BASE + "/" + REQUEST_ID + "/assignment")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"salesStaffId\":\"" + STAFF_ID + "\"}"), role))
                    .andExpect(status().is(managerStatus));
            mvc.perform(auth(post(SALES_BASE + "/" + REQUEST_ID + "/confirm")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"existingAppointmentId\":\"" + APPOINTMENT_ID + "\"}"), role))
                    .andExpect(status().is(salesStatus));
            mvc.perform(auth(post(SALES_BASE + "/" + REQUEST_ID + "/reject")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"reason\":\"Het xe lai thu\"}"), role))
                    .andExpect(status().is(salesStatus));
        }
    }

    @Test
    void createsCustomerRequestMapsTimeSlotToUtcAndHidesInternalFields() throws Exception {
        when(service.createForCustomer(any(), eq("idem-create-1"))).thenReturn(samplePending(STAFF_ID));

        String responseJson = mvc.perform(auth(post(CUSTOMER_BASE)
                        .header("Idempotency-Key", "idem-create-1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validCreateJson("08:00 \u2013 08:30")), "CUSTOMER"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.id").value(REQUEST_ID.toString()))
                .andExpect(jsonPath("$.data.requestCode").value("TDR-2026-0001"))
                .andExpect(jsonPath("$.data.trimId").value("camry-25q"))
                .andExpect(jsonPath("$.data.status").value("PENDING"))
                .andExpect(jsonPath("$.data.preferredStartAt").value("2026-12-30T01:00:00Z"))
                .andExpect(jsonPath("$.data.preferredEndAt").value("2026-12-30T01:30:00Z"))
                .andReturn()
                .getResponse()
                .getContentAsString();

        var captor = ArgumentCaptor.forClass(CustomerTestDriveRequestService.CreateCommand.class);
        verify(service).createForCustomer(captor.capture(), eq("idem-create-1"));
        var cmd = captor.getValue();
        assertThat(cmd.contactFullName()).isEqualTo("Nguyen Van A");
        assertThat(cmd.contactPhone()).isEqualTo("0909123456");
        assertThat(cmd.contactEmail()).isEqualTo("a@example.com");
        assertThat(cmd.modelCode()).isEqualTo("CAMRY");
        assertThat(cmd.trimId()).isEqualTo("camry-25q");
        assertThat(cmd.trimName()).isEqualTo("2.5Q 2026");
        assertThat(cmd.preferredStartAt()).isEqualTo(START_UTC);
        assertThat(cmd.preferredEndAt()).isEqualTo(END_UTC);
        assertThat(cmd.location()).isEqualTo("Showroom Mekong Auto");
        assertThat(cmd.notes()).isEqualTo("Lai thu buoi sang");

        for (String forbiddenKey : List.of(
                "customerUserId", "customerId", "assignedSalesStaffId", "assignedBy",
                "assignedAt", "handledBy", "handledAt", "appointmentId",
                "appointmentSalesStaffId", "version")) {
            assertThat(responseJson).doesNotContain("\"" + forbiddenKey + "\"");
        }
    }

    @Test
    void acceptsHyphenTimeSlotAndReadsConfirmedAppointmentSummaryForCustomer() throws Exception {
        when(service.createForCustomer(any(), eq("idem-hyphen"))).thenReturn(samplePending(null));
        mvc.perform(auth(post(CUSTOMER_BASE)
                        .header("Idempotency-Key", "idem-hyphen")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validCreateJson("08:00 - 08:30")), "CUSTOMER"))
                .andExpect(status().isCreated());

        when(service.getForCustomer(REQUEST_ID)).thenReturn(sampleConfirmed());
        mvc.perform(auth(get(CUSTOMER_BASE + "/" + REQUEST_ID), "CUSTOMER"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("CONFIRMED"))
                .andExpect(jsonPath("$.data.confirmedAppointment.status").value("SCHEDULED"))
                .andExpect(jsonPath("$.data.confirmedAppointment.vin").value("MR0BA8CD4N0024202"))
                .andExpect(jsonPath("$.data.confirmedAppointment.appointmentDate").value("2026-12-30T01:00:00Z"));
    }

    @Test
    void returns400OnInvalidPayloadsAndInvalidPathUuids() throws Exception {
        mvc.perform(auth(get(CUSTOMER_BASE + "/not-a-uuid"), "CUSTOMER"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_REQUEST"));
        mvc.perform(auth(get(SALES_BASE + "/not-a-uuid"), "SALES_MANAGER"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_REQUEST"));

        mvc.perform(auth(post(CUSTOMER_BASE)
                        .header("Idempotency-Key", "idem-bad-date")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validCreateJson("08:00 – 08:30").replace("2026-12-30", "2026-02-30")), "CUSTOMER"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_DATE"));

        mvc.perform(auth(post(CUSTOMER_BASE)
                        .header("Idempotency-Key", "idem-bad-slot")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validCreateJson("08:00")), "CUSTOMER"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_TIME_SLOT"));

        mvc.perform(auth(post(CUSTOMER_BASE)
                        .header("Idempotency-Key", "idem-missing-fields")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"), "CUSTOMER"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        mvc.perform(auth(post(SALES_BASE + "/" + REQUEST_ID + "/reject")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"   \"}"), "CAR_SALES_STAFF"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        mvc.perform(auth(patch(SALES_BASE + "/" + REQUEST_ID + "/assignment")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"salesStaffId\":\"" + STAFF_ID + "\",\"extra\":1}"), "SALES_MANAGER"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_REQUEST"));

        verifyNoInteractions(service);

        when(service.createForCustomer(any(), eq(null)))
                .thenThrow(new CustomerTestDriveRequestException(400, "IDEMPOTENCY_KEY_REQUIRED"));
        mvc.perform(auth(post(CUSTOMER_BASE)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validCreateJson("08:00 - 08:30")), "CUSTOMER"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("IDEMPOTENCY_KEY_REQUIRED"));
    }

    @Test
    void propagates404ForOtherUsersAnd409And422FromService() throws Exception {
        when(service.getForCustomer(REQUEST_ID))
                .thenThrow(new CustomerTestDriveRequestException(404, "CUSTOMER_TEST_DRIVE_REQUEST_NOT_FOUND"));
        mvc.perform(auth(get(CUSTOMER_BASE + "/" + REQUEST_ID), "CUSTOMER"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("CUSTOMER_TEST_DRIVE_REQUEST_NOT_FOUND"));

        when(service.getForSales(REQUEST_ID))
                .thenThrow(new CustomerTestDriveRequestException(404, "CUSTOMER_TEST_DRIVE_REQUEST_NOT_FOUND"));
        mvc.perform(auth(get(SALES_BASE + "/" + REQUEST_ID), "CAR_SALES_STAFF"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("CUSTOMER_TEST_DRIVE_REQUEST_NOT_FOUND"));

        when(service.createForCustomer(any(), eq("idem-conflict")))
                .thenThrow(new CustomerTestDriveRequestException(409, "IDEMPOTENCY_KEY_CONFLICT"));
        mvc.perform(auth(post(CUSTOMER_BASE)
                        .header("Idempotency-Key", "idem-conflict")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validCreateJson("08:00 - 08:30")), "CUSTOMER"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("IDEMPOTENCY_KEY_CONFLICT"));

        when(service.confirm(eq(REQUEST_ID), any()))
                .thenThrow(new CustomerTestDriveRequestException(409, "REQUEST_ALREADY_CONFIRMED"));
        mvc.perform(auth(post(SALES_BASE + "/" + REQUEST_ID + "/confirm")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"existingAppointmentId\":\"" + APPOINTMENT_ID + "\"}"), "SALES_MANAGER"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("REQUEST_ALREADY_CONFIRMED"));

        when(service.cancelForCustomer(eq(REQUEST_ID), any()))
                .thenThrow(new CustomerTestDriveRequestException(
                        422, "REQUEST_NOT_CANCELLABLE", Map.of("status", "CONFIRMED")));
        mvc.perform(auth(post(CUSTOMER_BASE + "/" + REQUEST_ID + "/cancel"), "CUSTOMER"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("REQUEST_NOT_CANCELLABLE"))
                .andExpect(jsonPath("$.details.status").value("CONFIRMED"));

        when(service.assign(REQUEST_ID, STAFF_ID))
                .thenThrow(new CustomerTestDriveRequestException(422, "REQUEST_NOT_ASSIGNABLE"));
        mvc.perform(auth(patch(SALES_BASE + "/" + REQUEST_ID + "/assignment")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"salesStaffId\":\"" + STAFF_ID + "\"}"), "SALES_MANAGER"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("REQUEST_NOT_ASSIGNABLE"));

        when(service.reject(eq(REQUEST_ID), any()))
                .thenThrow(new CustomerTestDriveRequestException(422, "REQUEST_NOT_REJECTABLE"));
        mvc.perform(auth(post(SALES_BASE + "/" + REQUEST_ID + "/reject")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Khong lien he duoc\"}"), "CAR_SALES_STAFF"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("REQUEST_NOT_REJECTABLE"));
    }

    @Test
    void salesListAndDetailReturnFullSalesFieldsAndPagingMeta() throws Exception {
        when(service.listForSales(CustomerTestDriveRequestStatus.PENDING, STAFF_ID, false, 2, 10))
                .thenReturn(new ApiResponse<>(
                        List.of(samplePending(STAFF_ID)),
                        null,
                        new PaginationMeta(2, 10, 11, 2)));

        mvc.perform(auth(get(SALES_BASE)
                        .param("status", "PENDING")
                        .param("assignedSalesStaffId", STAFF_ID.toString())
                        .param("unassignedOnly", "false")
                        .param("page", "2")
                        .param("pageSize", "10"), "SALES_MANAGER"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].id").value(REQUEST_ID.toString()))
                .andExpect(jsonPath("$.data[0].assignedSalesStaffId").value(STAFF_ID.toString()))
                .andExpect(jsonPath("$.meta.page").value(2))
                .andExpect(jsonPath("$.meta.pageSize").value(10))
                .andExpect(jsonPath("$.meta.total").value(11))
                .andExpect(jsonPath("$.meta.totalPages").value(2));
    }

    @Test
    void confirmsBothModesValidAndRejectsMixedMissingBadVinOrBadLicenseUrl() throws Exception {
        when(service.confirm(eq(REQUEST_ID), any())).thenReturn(sampleConfirmed());

        // Mode A: existingAppointmentId only
        mvc.perform(auth(post(SALES_BASE + "/" + REQUEST_ID + "/confirm")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"existingAppointmentId\":\"" + APPOINTMENT_ID + "\"}"), "CAR_SALES_STAFF"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("CONFIRMED"));

        // Mode B: new appointment with lowercase/whitespace VIN normalized
        mvc.perform(auth(post(SALES_BASE + "/" + REQUEST_ID + "/confirm")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "leadId": "%s",
                                  "vin": " mr0ba8cd4n0024202 ",
                                  "appointmentDate": "2026-12-30T08:00:00+07:00",
                                  "licenseImageUrl": "https://cdn.mekong.local/license.jpg"
                                }
                                """.formatted(LEAD_ID)), "SALES_MANAGER"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("CONFIRMED"));

        var captor = ArgumentCaptor.forClass(CustomerTestDriveRequestService.ConfirmCommand.class);
        verify(service, org.mockito.Mockito.times(2)).confirm(eq(REQUEST_ID), captor.capture());
        var modeBCmd = captor.getAllValues().get(1);
        assertThat(modeBCmd.existingAppointmentId()).isNull();
        assertThat(modeBCmd.leadId()).isEqualTo(LEAD_ID);
        assertThat(modeBCmd.vin()).isEqualTo("MR0BA8CD4N0024202");
        assertThat(modeBCmd.appointmentDate()).isEqualTo(START_UTC);
        assertThat(modeBCmd.licenseImageUrl()).isEqualTo("https://cdn.mekong.local/license.jpg");

        // Mixed mode -> 400
        mvc.perform(auth(post(SALES_BASE + "/" + REQUEST_ID + "/confirm")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "existingAppointmentId": "%s",
                                  "leadId": "%s",
                                  "vin": "MR0BA8CD4N0024202",
                                  "appointmentDate": "2026-12-30T08:00:00+07:00",
                                  "licenseImageUrl": "https://cdn.mekong.local/license.jpg"
                                }
                                """.formatted(APPOINTMENT_ID, LEAD_ID)), "SALES_MANAGER"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        // Missing fields -> 400
        mvc.perform(auth(post(SALES_BASE + "/" + REQUEST_ID + "/confirm")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"), "SALES_MANAGER"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        mvc.perform(auth(post(SALES_BASE + "/" + REQUEST_ID + "/confirm")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"leadId\":\"" + LEAD_ID + "\",\"vin\":\"MR0BA8CD4N0024202\"}"), "SALES_MANAGER"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        // Invalid VIN -> 400
        mvc.perform(auth(post(SALES_BASE + "/" + REQUEST_ID + "/confirm")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "leadId": "%s",
                                  "vin": "BAD_VIN_123",
                                  "appointmentDate": "2026-12-30T08:00:00+07:00",
                                  "licenseImageUrl": "https://cdn.mekong.local/license.jpg"
                                }
                                """.formatted(LEAD_ID)), "SALES_MANAGER"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        // Invalid licenseImageUrl -> 400
        mvc.perform(auth(post(SALES_BASE + "/" + REQUEST_ID + "/confirm")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "leadId": "%s",
                                  "vin": "MR0BA8CD4N0024202",
                                  "appointmentDate": "2026-12-30T08:00:00+07:00",
                                  "licenseImageUrl": "ftp://invalid.local/license.jpg"
                                }
                                """.formatted(LEAD_ID)), "SALES_MANAGER"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        verify(service, org.mockito.Mockito.times(2)).confirm(eq(REQUEST_ID), any());
    }

    private static String validCreateJson(String timeSlot) {
        return """
                {
                  "fullName": "Nguyen Van A",
                  "phone": "0909123456",
                  "email": "a@example.com",
                  "modelCode": "CAMRY",
                  "trimId": "camry-25q",
                  "trimName": "2.5Q 2026",
                  "date": "2026-12-30",
                  "timeSlot": "%s",
                  "location": "Showroom Mekong Auto",
                  "note": "Lai thu buoi sang"
                }
                """.formatted(timeSlot);
    }

    private static CustomerTestDriveRequestService.RequestResponse samplePending(UUID assignedStaffId) {
        return new CustomerTestDriveRequestService.RequestResponse(
                REQUEST_ID,
                "TDR-2026-0001",
                USER_ID,
                null,
                "Nguyen Van A",
                "0909123456",
                "a@example.com",
                "CAMRY",
                "camry-25q",
                "2.5Q 2026",
                START_UTC,
                END_UTC,
                "Showroom Mekong Auto",
                "Lai thu buoi sang",
                CustomerTestDriveRequestStatus.PENDING,
                assignedStaffId,
                assignedStaffId == null ? null : USER_ID,
                assignedStaffId == null ? null : START_UTC.minusHours(1),
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                1L,
                START_UTC.minusHours(2),
                START_UTC.minusHours(1));
    }

    private static CustomerTestDriveRequestService.RequestResponse sampleConfirmed() {
        return new CustomerTestDriveRequestService.RequestResponse(
                REQUEST_ID,
                "TDR-2026-0001",
                USER_ID,
                UUID.randomUUID(),
                "Nguyen Van A",
                "0909123456",
                "a@example.com",
                "CAMRY",
                "camry-25q",
                "2.5Q 2026",
                START_UTC,
                END_UTC,
                "Showroom Mekong Auto",
                "Lai thu buoi sang",
                CustomerTestDriveRequestStatus.CONFIRMED,
                STAFF_ID,
                USER_ID,
                START_UTC.minusHours(1),
                STAFF_ID,
                START_UTC.minusMinutes(30),
                null,
                null,
                APPOINTMENT_ID,
                TestDriveStatus.SCHEDULED,
                START_UTC,
                "MR0BA8CD4N0024202",
                STAFF_ID,
                2L,
                START_UTC.minusHours(2),
                START_UTC.minusMinutes(30));
    }

    private static CustomerTestDriveRequestService.RequestResponse sampleRejected() {
        return new CustomerTestDriveRequestService.RequestResponse(
                REQUEST_ID,
                "TDR-2026-0001",
                USER_ID,
                null,
                "Nguyen Van A",
                "0909123456",
                "a@example.com",
                "CAMRY",
                "camry-25q",
                "2.5Q 2026",
                START_UTC,
                END_UTC,
                "Showroom Mekong Auto",
                "Lai thu buoi sang",
                CustomerTestDriveRequestStatus.REJECTED,
                STAFF_ID,
                USER_ID,
                START_UTC.minusHours(1),
                STAFF_ID,
                START_UTC.minusMinutes(30),
                "Het xe lai thu",
                null,
                null,
                null,
                null,
                null,
                null,
                2L,
                START_UTC.minusHours(2),
                START_UTC.minusMinutes(30));
    }

    private static CustomerTestDriveRequestService.RequestResponse sampleCancelled() {
        return new CustomerTestDriveRequestService.RequestResponse(
                REQUEST_ID,
                "TDR-2026-0001",
                USER_ID,
                null,
                "Nguyen Van A",
                "0909123456",
                "a@example.com",
                "CAMRY",
                "camry-25q",
                "2.5Q 2026",
                START_UTC,
                END_UTC,
                "Showroom Mekong Auto",
                "Lai thu buoi sang",
                CustomerTestDriveRequestStatus.CANCELLED,
                null,
                null,
                null,
                USER_ID,
                START_UTC.minusMinutes(30),
                null,
                "Thay doi lich",
                null,
                null,
                null,
                null,
                null,
                2L,
                START_UTC.minusHours(2),
                START_UTC.minusMinutes(30));
    }

    private static MockHttpServletRequestBuilder auth(MockHttpServletRequestBuilder request, String role) {
        return request.header("X-Dev-User-Id", USER_ID.toString())
                .header("X-Dev-Role", role);
    }
}
