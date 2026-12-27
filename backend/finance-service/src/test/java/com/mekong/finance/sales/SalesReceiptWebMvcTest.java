package com.mekong.finance.sales;

import com.mekong.finance.controller.SalesReceiptController;
import com.mekong.finance.domain.PaymentMethod;
import com.mekong.finance.exception.GlobalExceptionHandler;
import com.mekong.finance.security.SecurityConfig;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(SalesReceiptController.class)
@Import({SecurityConfig.class,GlobalExceptionHandler.class})
class SalesReceiptWebMvcTest {
    @Autowired MockMvc mvc;
    @MockitoBean SalesReceiptService service;
    @MockitoBean JwtDecoder decoder;
    private static final String BODY="{\"amount\":200,\"currency\":\"VND\",\"paymentMethod\":\"BANK_TRANSFER\"}";
    @Test void onlyCashierCanWriteSalesReceipts() throws Exception {
        String url="/api/v1/finance/sales/vin-reservations/"+UUID.randomUUID()+"/deposits";
        mvc.perform(post(url).header("Idempotency-Key","key").contentType(MediaType.APPLICATION_JSON).content(BODY)).andExpect(status().isUnauthorized());
        for(String role:List.of("CAR_SALES_STAFF","SALES_MANAGER","GENERAL_MANAGER","SYSTEM_ADMIN","CUSTOMER")) {
            var token = jwt().authorities(new SimpleGrantedAuthority("ROLE_"+role));
            mvc.perform(post(url).with(token)
                    .header("Idempotency-Key","key").contentType(MediaType.APPLICATION_JSON).content(BODY)).andExpect(status().isForbidden());
            mvc.perform(post("/api/v1/finance/sales/contracts/"+UUID.randomUUID()+"/payments").with(token)
                    .header("Idempotency-Key","key").contentType(MediaType.APPLICATION_JSON).content(BODY)).andExpect(status().isForbidden());
            mvc.perform(get("/api/v1/finance/sales/receipts/"+UUID.randomUUID()).with(token)).andExpect(status().isForbidden());
            mvc.perform(post("/api/v1/finance/sales/contracts/"+UUID.randomUUID()+"/sync-balance").with(token)).andExpect(status().isForbidden());
            mvc.perform(post("/api/v1/finance/sales/receipts/"+UUID.randomUUID()+"/sync").with(token)).andExpect(status().isForbidden());
        }
        verifyNoInteractions(service);
    }
    @Test void receiptSummaryIsReadOnlyAndCashierOnly() throws Exception {
        UUID contract = UUID.randomUUID();
        var url = "/api/v1/finance/sales/contracts/" + contract + "/receipt-summary";
        mvc.perform(get(url)).andExpect(status().isUnauthorized());
        mvc.perform(get(url).with(jwt().authorities(new SimpleGrantedAuthority("ROLE_CAR_SALES_STAFF"))))
                .andExpect(status().isForbidden());
        verifyNoInteractions(service);
        when(service.receiptSnapshot(eq(contract), any())).thenReturn(
                new SalesReceiptService.ReceiptSnapshot(contract, new BigDecimal("300"), new BigDecimal("100"),
                        2, 1, "PENDING"));
        mvc.perform(get(url).with(jwt().authorities(new SimpleGrantedAuthority("ROLE_FINANCE_CASHIER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.financeConfirmedPaidAmount").value(300))
                .andExpect(jsonPath("$.salesConfirmedPaidAmount").value(100))
                .andExpect(jsonPath("$.pendingCount").value(1))
                .andExpect(jsonPath("$.syncStatus").value("PENDING"));
        verify(service).receiptSnapshot(eq(contract), any());
        verifyNoMoreInteractions(service);
    }

    @Test void pendingReceiptIsExplicit202AndAppliedReplayIs200() throws Exception {
        UUID reservation=UUID.randomUUID(),id=UUID.randomUUID();OffsetDateTime now=OffsetDateTime.now();
        var pending=new SalesReceipt(id,"DEPOSIT",reservation,null,UUID.randomUUID(),"RL4BZ3CDX00000001",new BigDecimal("200"),"VND",
                PaymentMethod.BANK_TRANSFER,UUID.randomUUID(),"PENDING","SALES_UNAVAILABLE",null,now,now);
        when(service.deposit(eq(reservation),eq("key"),any(),any())).thenReturn(new SalesReceiptService.Result(pending,false));
        mvc.perform(post("/api/v1/finance/sales/vin-reservations/"+reservation+"/deposits")
                .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_FINANCE_CASHIER"))).header("Idempotency-Key","key")
                .contentType(MediaType.APPLICATION_JSON).content(BODY)).andExpect(status().isAccepted())
                .andExpect(jsonPath("$.syncStatus").value("PENDING"));
        var applied=new SalesReceipt(id,pending.kind(),reservation,null,pending.leadId(),pending.vin(),pending.amount(),"VND",
                pending.paymentMethod(),pending.cashierId(),"APPLIED",null,null,now,now);
        when(service.deposit(eq(reservation),eq("key"),any(),any())).thenReturn(new SalesReceiptService.Result(applied,true));
        mvc.perform(post("/api/v1/finance/sales/vin-reservations/"+reservation+"/deposits")
                .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_FINANCE_CASHIER"))).header("Idempotency-Key","key")
                .contentType(MediaType.APPLICATION_JSON).content(BODY)).andExpect(status().isOk());
    }
    @Test void rejectsMissingKeyAndClientSuppliedActorOrAbsoluteBalance() throws Exception {
        String url="/api/v1/finance/sales/contracts/"+UUID.randomUUID()+"/payments";
        mvc.perform(post(url).with(jwt().authorities(new SimpleGrantedAuthority("ROLE_FINANCE_CASHIER")))
                .contentType(MediaType.APPLICATION_JSON).content(BODY)).andExpect(status().isBadRequest());
        mvc.perform(post(url).with(jwt().authorities(new SimpleGrantedAuthority("ROLE_FINANCE_CASHIER")))
                .header("Idempotency-Key","key").contentType(MediaType.APPLICATION_JSON)
                .content(BODY.replace("}",",\"confirmedPaidAmount\":9999}"))).andExpect(status().isBadRequest());
        verifyNoInteractions(service);
    }
}
