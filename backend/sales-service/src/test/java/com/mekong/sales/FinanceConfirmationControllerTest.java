package com.mekong.sales;

import com.mekong.sales.controller.FinanceConfirmationController;
import com.mekong.sales.entity.*;
import com.mekong.sales.mapper.ContractMapper;
import com.mekong.sales.mapper.VinReservationMapper;
import com.mekong.sales.repository.*;
import com.mekong.sales.security.*;
import com.mekong.sales.service.FinanceConfirmationService;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.SimpleTransactionStatus;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(controllers = FinanceConfirmationController.class, properties = {
    "sales.security.dev-auth-enabled=true", "sales.features.finance-confirmations-enabled=true"
})
@Import({SecurityConfig.class, ApiAuthenticationEntryPoint.class, ApiAccessDeniedHandler.class,
    CurrentActorProvider.class, FinanceConfirmationService.class, ContractMapper.class, VinReservationMapper.class})
@ActiveProfiles("dev")
class FinanceConfirmationControllerTest {
    private static final UUID RESERVATION = UUID.randomUUID();
    private static final UUID CONTRACT = UUID.randomUUID();
    private static final UUID DEPOSIT = UUID.randomUUID();
    private static final String ACTOR = "11111111-1111-4111-8111-111111111110";
    private static final String DEPOSIT_PATH = "/api/v1/sales/vin-reservations/" + RESERVATION + "/confirm-deposit";
    private static final String PAYMENT_PATH = "/api/v1/sales/contracts/" + CONTRACT + "/confirm-payment";
    @Autowired MockMvc mvc;
    @MockitoBean VinReservationRepository reservations;
    @MockitoBean ContractRepository contracts;
    @MockitoBean VehicleHandoverRepository handovers;
    @MockitoBean FinanceConfirmationLockRepository financeLocks;
    @MockitoBean VinReservationLockRepository locks;
    @MockitoBean EntityManager em;
    @MockitoBean PlatformTransactionManager transactions;
    private VinReservation reservation;
    private SalesContract contract;

    @BeforeEach void setup() {
        var now = OffsetDateTime.parse("2026-11-25T01:00:00Z");
        reservation = new VinReservation("MR0BA8CD4N0024202", UUID.randomUUID(), UUID.randomUUID(),
                UUID.randomUUID(), VinHoldType.STOCK_HOLD, now.plusHours(1));
        ReflectionTestUtils.setField(reservation, "id", RESERVATION);
        contract = new SalesContract("HDMB-TEST-P14", reservation, UUID.randomUUID(),
                ContractPaymentMethod.BANK_TRANSFER, new BigDecimal("1000.00"));
        ReflectionTestUtils.setField(contract, "id", CONTRACT);
        when(transactions.getTransaction(any())).thenAnswer(call -> new SimpleTransactionStatus());
        when(financeLocks.currentTime()).thenReturn(now);
        when(reservations.lockById(RESERVATION)).thenReturn(Optional.of(reservation));
        when(contracts.lockById(CONTRACT)).thenReturn(Optional.of(contract));
        when(reservations.saveAndFlush(any())).thenAnswer(call -> call.getArgument(0));
        when(contracts.saveAndFlush(any())).thenAnswer(call -> call.getArgument(0));
    }

    @Test void realControllerServiceWiringAcceptsExplicitIdsAndDerivesSnapshots() throws Exception {
        mvc.perform(finance(DEPOSIT_PATH, "{\"depositId\":\"" + DEPOSIT + "\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.id").value(RESERVATION.toString()))
                .andExpect(jsonPath("$.data.depositId").value(DEPOSIT.toString()))
                .andExpect(jsonPath("$.data.status").value("LOCKED"));
        mvc.perform(finance(PAYMENT_PATH, "{\"confirmedPaidAmount\":999.99}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.id").value(CONTRACT.toString()))
                .andExpect(jsonPath("$.data.paidAmount").value(999.99))
                .andExpect(jsonPath("$.data.contractStatus").value("DEPOSITED"));
        mvc.perform(finance(PAYMENT_PATH, "{\"confirmedPaidAmount\":1000}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.contractStatus").value("FULLY_PAID"))
                .andExpect(jsonPath("$.data.signedAt").isEmpty());
        verify(reservations, times(3)).lockById(RESERVATION);
    }

    @ParameterizedTest
    @CsvSource({"FINANCE_CASHIER,200", "SALES_MANAGER,403", "GENERAL_MANAGER,403", "SYSTEM_ADMIN,403",
        "CAR_SALES_STAFF,403", "CUSTOMER,403", "SERVICE_ADVISOR,403"})
    void sevenAuthenticatedRolesHaveOnlyOneWriter(String role, int expected) throws Exception {
        // The seventh role is not added to Sales' dev-header allowlist.
        mvc.perform(post(DEPOSIT_PATH).with(user(ACTOR).roles(role)).contentType(MediaType.APPLICATION_JSON)
                .content("{\"depositId\":\"" + DEPOSIT + "\"}"))
                .andExpect(status().is(expected));
        mvc.perform(post(PAYMENT_PATH).with(user(ACTOR).roles(role)).contentType(MediaType.APPLICATION_JSON)
                .content("{\"confirmedPaidAmount\":1000}"))
                .andExpect(status().is(expected));
        if (expected == 403) verifyNoInteractions(reservations, contracts, transactions);
    }

    @Test void anonymousAndInvalidDevRoleCannotWrite() throws Exception {
        for (String path : new String[] {DEPOSIT_PATH, PAYMENT_PATH}) {
            mvc.perform(post(path)).andExpect(status().isUnauthorized());
            mvc.perform(post(path).header("X-Dev-User-Id", ACTOR).header("X-Dev-Role", "SERVICE_ADVISOR"))
                    .andExpect(status().isUnauthorized());
        }
        verifyNoInteractions(reservations, contracts, transactions);
    }

    @ParameterizedTest
    @ValueSource(strings = {"{}", "{\"depositId\":null}", "{\"depositId\":\"invalid\"}",
        "{\"depositId\":\"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa\",\"confirmedBy\":\"actor\"}"})
    void rejectsInvalidDepositBodies(String body) throws Exception {
        mvc.perform(finance(DEPOSIT_PATH, body)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.length()").value(6));
        verifyNoInteractions(reservations, contracts, transactions);
    }

    @ParameterizedTest
    @ValueSource(strings = {"{}", "{\"confirmedPaidAmount\":null}", "{\"confirmedPaidAmount\":0}",
        "{\"confirmedPaidAmount\":-1}", "{\"confirmedPaidAmount\":1.001}",
        "{\"confirmedPaidAmount\":1,\"contractStatus\":\"FULLY_PAID\"}"})
    void rejectsInvalidPaymentBodies(String body) throws Exception {
        mvc.perform(finance(PAYMENT_PATH, body)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.length()").value(6));
        verifyNoInteractions(reservations, contracts, transactions);
    }

    @Test void failuresUseSixFieldEnvelopeAndCorrectStatus() throws Exception {
        mvc.perform(finance(PAYMENT_PATH, "{\"confirmedPaidAmount\":1}"))
                .andExpect(status().isUnprocessableEntity()).andExpect(jsonPath("$.code").value("DEPOSIT_NOT_CONFIRMED"));
        reservation.confirmDeposit(DEPOSIT);
        mvc.perform(finance(DEPOSIT_PATH, "{\"depositId\":\"" + UUID.randomUUID() + "\"}"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("RESERVATION_DEPOSIT_CONFLICT"));
        String absent = "/api/v1/sales/contracts/" + UUID.randomUUID() + "/confirm-payment";
        mvc.perform(finance(absent, "{\"confirmedPaidAmount\":1}"))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.length()").value(6))
                .andExpect(jsonPath("$.status").value(404)).andExpect(jsonPath("$.code").value("CONTRACT_NOT_FOUND"))
                .andExpect(jsonPath("$.message").isString()).andExpect(jsonPath("$.details").isMap())
                .andExpect(jsonPath("$.timestamp").isString()).andExpect(jsonPath("$.path").value(absent));
        mvc.perform(finance("/api/v1/sales/contracts/invalid/confirm-payment", "{\"confirmedPaidAmount\":1}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_REQUEST"));
    }

    private static MockHttpServletRequestBuilder finance(String path, String body) {
        return post(path).header("X-Dev-User-Id", ACTOR).header("X-Dev-Role", "FINANCE_CASHIER")
                .contentType(MediaType.APPLICATION_JSON).content(body);
    }
}
