package com.mekong.sales;

import com.mekong.sales.controller.CustomerProgressController;
import com.mekong.sales.dto.request.CustomerContractListRequest;
import com.mekong.sales.dto.response.ApiResponse;
import com.mekong.sales.dto.response.CustomerContractProgressDto;
import com.mekong.sales.dto.response.CustomerContractSummaryDto;
import com.mekong.sales.dto.response.PaginationMeta;
import com.mekong.sales.entity.BankLoanDossierStatus;
import com.mekong.sales.entity.ContractItemType;
import com.mekong.sales.entity.ContractPaymentMethod;
import com.mekong.sales.entity.ContractStatus;
import com.mekong.sales.entity.HandoverStatus;
import com.mekong.sales.entity.RegistrationExpenseStatus;
import com.mekong.sales.entity.VinHoldType;
import com.mekong.sales.entity.VinReservationStatus;
import com.mekong.sales.exception.ContractException;
import com.mekong.sales.security.ApiAccessDeniedHandler;
import com.mekong.sales.security.ApiAuthenticationEntryPoint;
import com.mekong.sales.security.CurrentActor;
import com.mekong.sales.security.SecurityConfig;
import com.mekong.sales.service.CustomerProgressService;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = CustomerProgressController.class, properties = {
        "sales.security.dev-auth-enabled=true",
        "sales.features.customer-progress-enabled=true"
})
@Import({SecurityConfig.class, ApiAuthenticationEntryPoint.class, ApiAccessDeniedHandler.class})
@ActiveProfiles("dev")
class CustomerProgressControllerTest {
    private static final String BASE = "/api/v1/sales/me/contracts";
    private static final UUID USER_ID = UUID.fromString("11111111-1111-4111-8111-111111111201");
    private static final UUID CONTRACT_ID = UUID.fromString("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
    private static final OffsetDateTime NOW_UTC = OffsetDateTime.of(2026, 11, 25, 1, 0, 0, 0, ZoneOffset.UTC);

    @Autowired
    MockMvc mvc;

    @MockitoBean
    CustomerProgressService service;

    @Test
    void roleMatrixAllowsOnlyCustomerAndRejectsAnonymous() throws Exception {
        when(service.listContracts(any())).thenReturn(new ApiResponse<>(List.of(), null, new PaginationMeta(1, 20, 0, 0)));
        when(service.getContractProgress(CONTRACT_ID)).thenReturn(sampleProgress(null, null));

        mvc.perform(get(BASE)).andExpect(status().isUnauthorized());
        mvc.perform(get(BASE + "/" + CONTRACT_ID + "/progress")).andExpect(status().isUnauthorized());

        for (String role : CurrentActor.ALLOWED_ROLES) {
            int expected = "CUSTOMER".equals(role) ? 200 : 403;
            mvc.perform(auth(get(BASE), role)).andExpect(status().is(expected));
            mvc.perform(auth(get(BASE + "/" + CONTRACT_ID + "/progress"), role)).andExpect(status().is(expected));
        }
    }

    @Test
    void bindsValidQueryParametersAndRejectsInvalidInputs() throws Exception {
        when(service.listContracts(any())).thenReturn(new ApiResponse<>(List.of(), null, new PaginationMeta(2, 10, 0, 0)));

        mvc.perform(auth(get(BASE)
                        .param("page", "2")
                        .param("pageSize", "10")
                        .param("sort", "totalPrice,asc")
                        .param("contractStatus", "DEPOSITED"), "CUSTOMER"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.meta.page").value(2))
                .andExpect(jsonPath("$.meta.pageSize").value(10));

        var captor = ArgumentCaptor.forClass(CustomerContractListRequest.class);
        verify(service).listContracts(captor.capture());
        assertThat(captor.getValue().getPage()).isEqualTo(2);
        assertThat(captor.getValue().getPageSize()).isEqualTo(10);
        assertThat(captor.getValue().getSort()).isEqualTo("totalPrice,asc");
        assertThat(captor.getValue().getContractStatus()).isEqualTo(ContractStatus.DEPOSITED);

        mvc.perform(auth(get(BASE + "/not-a-uuid/progress"), "CUSTOMER"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_REQUEST"));
        mvc.perform(auth(get(BASE).param("page", "0"), "CUSTOMER")).andExpect(status().isBadRequest());
        mvc.perform(auth(get(BASE).param("pageSize", "101"), "CUSTOMER")).andExpect(status().isBadRequest());
        mvc.perform(auth(get(BASE).param("sort", "vin,asc"), "CUSTOMER")).andExpect(status().isBadRequest());
        mvc.perform(auth(get(BASE).param("contractStatus", "UNKNOWN"), "CUSTOMER")).andExpect(status().isBadRequest());
    }

    @Test
    void propagates404ContractNotFoundInStandardSixFieldErrorFormat() throws Exception {
        when(service.getContractProgress(CONTRACT_ID)).thenThrow(new ContractException(404, "CONTRACT_NOT_FOUND"));

        mvc.perform(auth(get(BASE + "/" + CONTRACT_ID + "/progress"), "CUSTOMER"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404))
                .andExpect(jsonPath("$.code").value("CONTRACT_NOT_FOUND"))
                .andExpect(jsonPath("$.message").exists())
                .andExpect(jsonPath("$.details").exists())
                .andExpect(jsonPath("$.timestamp").exists())
                .andExpect(jsonPath("$.path").value(BASE + "/" + CONTRACT_ID + "/progress"));
    }

    @Test
    void serializesProgressKeepingMeaningfulNullsAndExcludingSensitiveFields() throws Exception {
        var handover = new CustomerContractProgressDto.HandoverDto(
                UUID.randomUUID(), "MR0BA8CD4N0024202", HandoverStatus.COMPLETED, NOW_UTC);
        var reservation = new CustomerContractProgressDto.ReservationDto(
                UUID.randomUUID(), VinHoldType.STOCK_HOLD, VinReservationStatus.CONVERTED_CONTRACT,
                NOW_UTC.plusDays(2), true);
        when(service.getContractProgress(CONTRACT_ID)).thenReturn(sampleProgress(reservation, handover));

        String json = mvc.perform(auth(get(BASE + "/" + CONTRACT_ID + "/progress"), "CUSTOMER"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.contract.signedAt").isEmpty())
                .andExpect(jsonPath("$.data.contract.remainingAmount").value(400.0))
                .andExpect(jsonPath("$.data.registrationExpenses[0].refundOrSupplementAmount").isEmpty())
                .andExpect(jsonPath("$.data.bankLoanDossiers[0].disbursedAt").isEmpty())
                .andExpect(jsonPath("$.data.handover.status").value("COMPLETED"))
                .andReturn()
                .getResponse()
                .getContentAsString();

        for (String forbiddenKey : List.of(
                "identityNumber", "address", "notes", "checklistResult", "customerSignatureUrl",
                "salesStaffId", "approvedByManagerId", "updatedBy", "assignedStaffId",
                "depositId", "applicationReference", "guaranteeLetterUrl", "interestRateAnnual",
                "promotionId", "releaseReason", "odometerReading", "customerId", "leadId",
                "quotationId", "reservationId", "contractId")) {
            assertThat(json).doesNotContain("\"" + forbiddenKey + "\"");
        }
    }

    @Test
    void verifyNoServiceCallOnInvalidUuid() throws Exception {
        mvc.perform(auth(get(BASE + "/invalid-uuid/progress"), "CUSTOMER")).andExpect(status().isBadRequest());
        verifyNoInteractions(service);
    }

    private static CustomerContractProgressDto sampleProgress(
            CustomerContractProgressDto.ReservationDto reservation,
            CustomerContractProgressDto.HandoverDto handover) {
        var contract = new CustomerContractSummaryDto(
                CONTRACT_ID, "HDMB-2026-0001", "MR0BA8CD4N0024202", ContractStatus.DEPOSITED,
                ContractPaymentMethod.FINANCING, new BigDecimal("1000.00"), new BigDecimal("600.00"),
                new BigDecimal("400.00"), false, null, NOW_UTC, NOW_UTC);
        var item = new CustomerContractProgressDto.ItemDto(
                UUID.randomUUID(), ContractItemType.VEHICLE, "Toyota Camry", 1,
                new BigDecimal("1000.00"), new BigDecimal("0.00"), new BigDecimal("1000.00"));
        var expense = new CustomerContractProgressDto.RegistrationExpenseDto(
                UUID.randomUUID(), "DKH-2026-0001", RegistrationExpenseStatus.PREPARING,
                new BigDecimal("10.00"), new BigDecimal("2.00"), new BigDecimal("1.00"),
                new BigDecimal("3.00"), new BigDecimal("16.00"), new BigDecimal("16.00"),
                null, null, null, NOW_UTC);
        var dossier = new CustomerContractProgressDto.BankLoanDossierDto(
                UUID.randomUUID(), "Vietcombank", BankLoanDossierStatus.APPROVED,
                new BigDecimal("700.00"), new BigDecimal("650.00"), 60, null, NOW_UTC);
        return new CustomerContractProgressDto(contract, List.of(item), reservation, List.of(expense), List.of(dossier), handover);
    }

    private static MockHttpServletRequestBuilder auth(MockHttpServletRequestBuilder request, String role) {
        return request.header("X-Dev-User-Id", USER_ID.toString())
                .header("X-Dev-Role", role);
    }
}
