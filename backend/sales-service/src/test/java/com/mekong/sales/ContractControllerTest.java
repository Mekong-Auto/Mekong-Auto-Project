package com.mekong.sales;

import com.mekong.sales.dto.response.CancelContractResponse;
import com.mekong.sales.dto.response.ContractItemResponse;
import com.mekong.sales.dto.response.ContractResponse;
import com.mekong.sales.dto.response.ContractWorkflowResponse;
import com.mekong.sales.entity.ContractItemType;
import com.mekong.sales.entity.ContractPaymentMethod;
import com.mekong.sales.entity.ContractStatus;
import com.mekong.sales.entity.VinReservationStatus;
import com.mekong.sales.exception.ContractException;
import com.mekong.sales.service.ContractService;
import com.mekong.sales.service.ContractWorkflowService;
import com.mekong.sales.security.CurrentActor;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(com.mekong.sales.controller.ContractController.class)
@Import({com.mekong.sales.security.SecurityConfig.class,
        com.mekong.sales.security.ApiAccessDeniedHandler.class,
        com.mekong.sales.security.ApiAuthenticationEntryPoint.class})
@ActiveProfiles("dev")
@TestPropertySource(properties = "sales.security.dev-auth-enabled=true")
class ContractControllerTest {
    private static final String BASE = "/api/v1/sales/contracts";
    private static final String ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    @Autowired MockMvc mvc;
    @MockitoBean ContractService service;
    @MockitoBean ContractWorkflowService workflowService;

    @Test void roleMatrixForEveryEndpoint() throws Exception {
        for (String role : CurrentActor.ALLOWED_ROLES) {
            boolean write = role.equals("CAR_SALES_STAFF") || role.equals("SALES_MANAGER");
            boolean manager = role.equals("SALES_MANAGER");
            boolean read = write || role.equals("GENERAL_MANAGER") || role.equals("FINANCE_CASHIER");
            mvc.perform(get(BASE).headers(headers(role))).andExpect(status().is(read ? 200 : 403));
            mvc.perform(get(BASE + "/" + ID).headers(headers(role))).andExpect(status().is(read ? 200 : 403));
            mvc.perform(post(BASE).headers(headers(role)).contentType("application/json")
                    .content("{\"reservationId\":\"" + ID + "\"}")).andExpect(status().is(write ? 201 : 403));
            mvc.perform(patch(BASE + "/" + ID).headers(headers(role)).contentType("application/json").content("{}"))
                    .andExpect(status().is(write ? 200 : 403));
            mvc.perform(post(BASE + "/" + ID + "/sign").headers(headers(role)))
                    .andExpect(status().is(write ? 200 : 403));
            mvc.perform(post(BASE + "/" + ID + "/cancel").headers(headers(role)).contentType("application/json")
                    .content("{\"reason\":\"Khách đổi ý\"}")).andExpect(status().is(write ? 200 : 403));
            mvc.perform(get(BASE + "/review-queue").headers(headers(role)))
                    .andExpect(status().is(manager ? 200 : 403));
            mvc.perform(post(BASE + "/" + ID + "/workflow/submit").headers(headers(role)))
                    .andExpect(status().is(write ? 200 : 403));
            mvc.perform(post(BASE + "/" + ID + "/workflow/review").headers(headers(role))
                            .contentType("application/json").content("{\"decision\":\"APPROVE\"}"))
                    .andExpect(status().is(manager ? 200 : 403));
        }
    }

    @Test void anonymousAndStaffFilterAndInvalidFields() throws Exception {
        mvc.perform(get(BASE)).andExpect(status().isUnauthorized());
        mvc.perform(post(BASE + "/" + ID + "/sign")).andExpect(status().isUnauthorized());
        mvc.perform(post(BASE + "/" + ID + "/cancel")).andExpect(status().isUnauthorized());
        mvc.perform(get(BASE + "?salesStaffId=invalid").headers(headers("CAR_SALES_STAFF"))).andExpect(status().isForbidden());
        for (String name : new String[]{"vin", "customerId", "salesStaffId", "totalPrice", "contractStatus"}) {
            mvc.perform(post(BASE).headers(headers("SALES_MANAGER")).contentType("application/json")
                    .content("{\"reservationId\":\"" + ID + "\",\"" + name + "\":null}")).andExpect(status().isBadRequest());
        }
        mvc.perform(post(BASE).headers(headers("SALES_MANAGER")).contentType("application/json").content("{}"))
                .andExpect(status().isBadRequest());
        mvc.perform(patch(BASE + "/" + ID).headers(headers("SALES_MANAGER")).contentType("application/json")
                .content("{\"paymentMethodExpected\":null}")).andExpect(status().isBadRequest());
    }

    @Test void cancellationReturnsStateAndRejectsMissingOrUnexpectedInput() throws Exception {
        var id = UUID.fromString(ID);
        var cancelled = new ContractResponse(id, "HDMB-2026-0001", null, null, id, id, null, id,
                "MR0BA8CD4N0024201", BigDecimal.TEN, BigDecimal.ZERO, ContractStatus.CANCELLED,
                ContractPaymentMethod.CASH, null, false, List.of(), null, null, null);
        when(service.cancel(id, "Khách đổi xe")).thenReturn(new CancelContractResponse(cancelled, VinReservationStatus.CANCELLED));
        mvc.perform(post(BASE + "/" + ID + "/cancel").headers(headers("CAR_SALES_STAFF"))
                        .contentType("application/json").content("{\"reason\":\"  Khách đổi xe  \"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.contract.contractStatus").value("CANCELLED"))
                .andExpect(jsonPath("$.data.reservationStatus").value("CANCELLED"));
        verify(service).cancel(id, "Khách đổi xe");
        clearInvocations(service);
        for (String body : List.of("{}", "{\"reason\":\" \"}", "{\"reason\":123}",
                "{\"reason\":\"Khách đổi xe\",\"contractStatus\":\"CANCELLED\"}", "{\"reason\":\"" + "x".repeat(501) + "\"}")) {
            mvc.perform(post(BASE + "/" + ID + "/cancel").headers(headers("SALES_MANAGER"))
                            .contentType("application/json").content(body)).andExpect(status().isBadRequest());
        }
        verify(service, never()).cancel(any(), any());
        when(service.cancel(id, "Khách đổi xe")).thenThrow(new ContractException(422, "LOAN_DOSSIER_EXISTS"));
        mvc.perform(post(BASE + "/" + ID + "/cancel").headers(headers("SALES_MANAGER"))
                        .contentType("application/json").content("{\"reason\":\"Khách đổi xe\"}"))
                .andExpect(status().isUnprocessableEntity()).andExpect(jsonPath("$.code").value("LOAN_DOSSIER_EXISTS"));
    }

    @Test void createAndGetReturnSnapshotItems() throws Exception {
        UUID contractId = UUID.fromString(ID);
        UUID itemId = UUID.fromString("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
        var snapshotItems = List.of(
                new ContractItemResponse(itemId, ContractItemType.VEHICLE, "Xe theo báo giá BG-2026-0001",
                        1, new BigDecimal("1000.00"), new BigDecimal("50.00"), new BigDecimal("950.00"), null),
                new ContractItemResponse(UUID.fromString("cccccccc-cccc-4ccc-8ccc-cccccccccccc"),
                        ContractItemType.ACCESSORY, "Tổng phụ kiện theo báo giá",
                        1, new BigDecimal("25.00"), new BigDecimal("0.00"), new BigDecimal("25.00"), null));
        var response = new ContractResponse(contractId, "HDMB-2026-0001", UUID.randomUUID(), contractId,
                UUID.randomUUID(), UUID.randomUUID(), null, contractId, "MR0BA8CD4N0024201",
                new BigDecimal("975.00"), new BigDecimal("0.00"), ContractStatus.DRAFT,
                ContractPaymentMethod.CASH, null, false, snapshotItems, null, null, null);
        when(service.create(any())).thenReturn(response);
        when(service.get(contractId)).thenReturn(response);

        mvc.perform(post(BASE).headers(headers("CAR_SALES_STAFF")).contentType("application/json")
                        .content("{\"reservationId\":\"" + ID + "\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.items.length()").value(2))
                .andExpect(jsonPath("$.data.items[0].itemType").value("VEHICLE"))
                .andExpect(jsonPath("$.data.items[0].itemName").value("Xe theo báo giá BG-2026-0001"))
                .andExpect(jsonPath("$.data.items[0].lineTotal").value(950.00))
                .andExpect(jsonPath("$.data.items[1].itemType").value("ACCESSORY"));

        mvc.perform(get(BASE + "/" + ID).headers(headers("CAR_SALES_STAFF")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items.length()").value(2))
                .andExpect(jsonPath("$.data.items[0].id").value(itemId.toString()))
                .andExpect(jsonPath("$.data.items[1].lineTotal").value(25.00));
    }

    @Test void signAcceptsEmptyBodyAndEmptyObjectAndRejectsInvalidPayloads() throws Exception {
        UUID contractId = UUID.fromString(ID);
        UUID itemId = UUID.fromString("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
        OffsetDateTime signedAtUtc = OffsetDateTime.of(2026, 12, 1, 4, 30, 0, 0, ZoneOffset.UTC);
        var snapshotItems = List.of(new ContractItemResponse(
                itemId, ContractItemType.VEHICLE, "Xe theo báo giá BG-2026-0001",
                1, new BigDecimal("1000.00"), new BigDecimal("0.00"), new BigDecimal("1000.00"), null));
        var response = new ContractResponse(contractId, "HDMB-2026-0001", UUID.randomUUID(), contractId,
                UUID.randomUUID(), UUID.randomUUID(), null, contractId, "MR0BA8CD4N0024201",
                new BigDecimal("1000.00"), new BigDecimal("0.00"), ContractStatus.DRAFT,
                ContractPaymentMethod.CASH, signedAtUtc, false, snapshotItems, signedAtUtc, signedAtUtc, null);
        when(service.get(contractId)).thenReturn(response);
        when(workflowService.verifySignature(contractId)).thenReturn(
                new ContractWorkflowResponse(contractId,
                        com.mekong.sales.entity.ContractWorkflowStatus.VERIFIED, List.of(), null));

        mvc.perform(post(BASE + "/" + ID + "/sign").headers(headers("SALES_MANAGER")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.id").value(ID))
                .andExpect(jsonPath("$.data.signedAt").value("2026-12-01T04:30:00Z"))
                .andExpect(jsonPath("$.data.items.length()").value(1))
                .andExpect(jsonPath("$.data.items[0].id").value(itemId.toString()));

        mvc.perform(post(BASE + "/" + ID + "/sign").headers(headers("SALES_MANAGER"))
                        .contentType("application/json").content("{}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.signedAt").value("2026-12-01T04:30:00Z"));

        clearInvocations(service, workflowService);

        String oversized = "{\"extra\":\"" + "a".repeat(65536) + "\"}";
        for (String invalid : new String[]{
                "{\"signedAt\":\"2026-12-01T04:30:00Z\"}",
                "{\"extra\":true}",
                oversized,
                "{} trailing",
                "null",
                "[]",
                "\"text\"",
                "123"
        }) {
            mvc.perform(post(BASE + "/" + ID + "/sign").headers(headers("SALES_MANAGER"))
                            .contentType("application/json").content(invalid))
                    .andExpect(status().isBadRequest());
        }

        mvc.perform(post(BASE + "/not-a-uuid/sign").headers(headers("SALES_MANAGER")))
                .andExpect(status().isBadRequest());

        verify(workflowService, never()).verifySignature(any());
    }

    @Test void signAllowsExactly4096ByteEmptyObject() throws Exception {
        UUID contractId = UUID.fromString(ID);
        OffsetDateTime signedAtUtc = OffsetDateTime.of(2026, 12, 1, 4, 30, 0, 0, ZoneOffset.UTC);
        var response = new ContractResponse(contractId, "HDMB-2026-0001", UUID.randomUUID(), contractId,
                UUID.randomUUID(), UUID.randomUUID(), null, contractId, "MR0BA8CD4N0024201",
                new BigDecimal("1000.00"), new BigDecimal("0.00"), ContractStatus.DRAFT,
                ContractPaymentMethod.CASH, signedAtUtc, false, List.of(), signedAtUtc, signedAtUtc, null);
        when(service.get(contractId)).thenReturn(response);
        when(workflowService.verifySignature(contractId)).thenReturn(
                new ContractWorkflowResponse(contractId,
                        com.mekong.sales.entity.ContractWorkflowStatus.VERIFIED, List.of(), null));

        String exact4096 = "{}" + " ".repeat(4094);
        assertThat(exact4096.getBytes(StandardCharsets.UTF_8)).hasSize(4096);

        mvc.perform(post(BASE + "/" + ID + "/sign").headers(headers("SALES_MANAGER"))
                        .contentType("application/json").content(exact4096))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.signedAt").value("2026-12-01T04:30:00Z"));

        verify(workflowService, times(1)).verifySignature(contractId);
    }

    @Test void signRejectsOver4096BytesTrailingAndMalformedJsonWithoutCallingService() throws Exception {
        String over4096WithTrailer = "{}" + " ".repeat(4094) + "x";
        String over4096Spaces = "{}" + " ".repeat(4095);
        assertThat(over4096WithTrailer.getBytes(StandardCharsets.UTF_8)).hasSize(4097);
        assertThat(over4096Spaces.getBytes(StandardCharsets.UTF_8)).hasSize(4097);

        for (String invalid : new String[]{
                over4096WithTrailer,
                over4096Spaces,
                "{}{}",
                "{",
                "{\"signedAt\":null}"
        }) {
            mvc.perform(post(BASE + "/" + ID + "/sign").headers(headers("SALES_MANAGER"))
                            .contentType("application/json").content(invalid))
                    .andExpect(status().isBadRequest());
        }

        verify(workflowService, never()).verifySignature(any());
    }

    @Test void signEndpointReturnsMissingContractFromWorkflowService() throws Exception {
        UUID contractId = UUID.fromString(ID);
        when(workflowService.verifySignature(contractId)).thenThrow(new ContractException(404, "CONTRACT_NOT_FOUND"));
        mvc.perform(post(BASE + "/" + ID + "/sign").headers(headers("SALES_MANAGER")))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("CONTRACT_NOT_FOUND"));
    }

    @Test void verifyAndSignBothReturn404And503WhenSignedDocumentMissingOrStorageUnavailable() throws Exception {
        UUID contractId = UUID.fromString(ID);
        when(workflowService.verifySignature(contractId))
                .thenThrow(new ContractException(404, "CONTRACT_SIGNED_DOCUMENT_NOT_FOUND"))
                .thenThrow(new ContractException(404, "CONTRACT_SIGNED_DOCUMENT_NOT_FOUND"))
                .thenThrow(new ContractException(503, "CONTRACT_DOCUMENT_STORAGE_UNAVAILABLE"));

        mvc.perform(post(BASE + "/" + ID + "/workflow/verify").headers(headers("SALES_MANAGER")))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("CONTRACT_SIGNED_DOCUMENT_NOT_FOUND"));

        mvc.perform(post(BASE + "/" + ID + "/sign").headers(headers("SALES_MANAGER")))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("CONTRACT_SIGNED_DOCUMENT_NOT_FOUND"));

        mvc.perform(post(BASE + "/" + ID + "/workflow/verify").headers(headers("SALES_MANAGER")))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("CONTRACT_DOCUMENT_STORAGE_UNAVAILABLE"));

        verify(service, never()).get(contractId);
    }

    private static org.springframework.http.HttpHeaders headers(String role) {
        var headers = new org.springframework.http.HttpHeaders();
        headers.set("X-Dev-Role", role);
        headers.set("X-Dev-User-Id", ID);
        return headers;
    }
}
