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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(SalesReceiptController.class)
@Import({SecurityConfig.class,GlobalExceptionHandler.class})
class SalesReceiptWebMvcTest {
    private static final String RECEIPTS = "/api/v1/finance/sales/receipts";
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

    @Test void historyIsCashierOnlyAndDefaultsToTheLatestTwenty() throws Exception {
        mvc.perform(get(RECEIPTS)).andExpect(status().isUnauthorized());
        for (String role : List.of("CAR_SALES_STAFF", "SALES_MANAGER", "GENERAL_MANAGER", "SYSTEM_ADMIN", "CUSTOMER")) {
            mvc.perform(get(RECEIPTS).with(jwt().authorities(new SimpleGrantedAuthority("ROLE_" + role))))
                    .andExpect(status().isForbidden());
        }
        verifyNoInteractions(service);
        when(service.list(isNull(), isNull(), isNull(), eq(1), eq(20), any()))
                .thenReturn(new SalesReceiptService.ReceiptPage(List.of(), 1, 20, false));
        mvc.perform(get(RECEIPTS).with(jwt().authorities(new SimpleGrantedAuthority("ROLE_FINANCE_CASHIER"))))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.items.length()").value(0))
                .andExpect(jsonPath("$.page").value(1))
                .andExpect(jsonPath("$.pageSize").value(20))
                .andExpect(jsonPath("$.hasNext").value(false));
    }

    @Test void historyBindsFiltersAndRejectsUnknownValues() throws Exception {
        var token = jwt().authorities(new SimpleGrantedAuthority("ROLE_FINANCE_CASHIER"));
        UUID contract = UUID.randomUUID();
        var kind = SalesReceiptService.Kind.CONTRACT_PAYMENT;
        var sync = SalesReceiptService.SyncStatus.PENDING;
        when(service.list(eq(kind), eq(contract), eq(sync), eq(2), eq(5), any()))
                .thenReturn(new SalesReceiptService.ReceiptPage(List.of(), 2, 5, true));
        mvc.perform(get(RECEIPTS).with(token).param("kind", kind.name()).param("sourceId", contract.toString())
                        .param("syncStatus", sync.name()).param("page", "2").param("pageSize", "5"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.hasNext").value(true));
        mvc.perform(get(RECEIPTS).with(token).param("syncStatus", "UNKNOWN"))
                .andExpect(status().isBadRequest());
        mvc.perform(get(RECEIPTS).with(token).param("sourceId", "invalid-uuid"))
                .andExpect(status().isBadRequest());
        verify(service).list(eq(kind), eq(contract), eq(sync), eq(2), eq(5), any());
        verifyNoMoreInteractions(service);
    }

    @Test void cashierCanPreflightTheConfiguredDirectFinanceEndpoint() throws Exception {
        mvc.perform(options(RECEIPTS).header("Origin", "http://localhost:5174")
                        .header("Access-Control-Request-Method", "GET")
                        .header("Access-Control-Request-Headers", "authorization"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:5174"));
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
