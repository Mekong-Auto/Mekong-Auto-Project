package com.mekong.finance.client;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.finance.exception.FinanceException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import java.math.BigDecimal;
import java.util.UUID;
import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.*;
import static org.springframework.test.web.client.response.MockRestResponseCreators.*;

class RestSalesGatewayTest {
    MockRestServiceServer server; RestSalesGateway gateway;
    @BeforeEach void init(){
        var builder=RestClient.builder().baseUrl("http://sales.test");server=MockRestServiceServer.bindTo(builder).build();
        gateway=new RestSalesGateway(builder.build(),new ObjectMapper().findAndRegisterModules());
        var jwt=Jwt.withTokenValue("fixture-token").header("alg","RS256").subject(UUID.randomUUID().toString()).build();
        SecurityContextHolder.getContext().setAuthentication(new JwtAuthenticationToken(jwt));
    }
    @AfterEach void clear(){SecurityContextHolder.clearContext();}
    @Test void forwardsBearerAndUsesP14AbsoluteAmountOnly(){
        UUID id=UUID.randomUUID();
        server.expect(requestTo("http://sales.test/api/v1/sales/contracts/"+id+"/confirm-payment"))
                .andExpect(method(HttpMethod.POST)).andExpect(header("Authorization","Bearer fixture-token"))
                .andExpect(content().json("{\"confirmedPaidAmount\":500.00}"))
                .andRespond(withSuccess("{\"data\":{\"id\":\""+id+"\",\"paidAmount\":500.00}}",MediaType.APPLICATION_JSON));
        gateway.confirmPayment(id,new BigDecimal("500.00"));server.verify();
    }
    @Test void postsRealFinanceReferenceForDeposit(){
        UUID id=UUID.randomUUID(),receipt=UUID.randomUUID();
        server.expect(requestTo("http://sales.test/api/v1/sales/vin-reservations/"+id+"/confirm-deposit"))
                .andExpect(content().json("{\"depositId\":\""+receipt+"\"}"))
                .andRespond(withSuccess("{\"data\":{\"id\":\""+id+"\",\"depositId\":\""+receipt+"\",\"status\":\"LOCKED\"}}",MediaType.APPLICATION_JSON));
        gateway.confirmDeposit(id,receipt);server.verify();
    }
    @Test void rejectsWrongIdAndPreservesSafeSalesErrorCode(){
        UUID id=UUID.randomUUID();
        server.expect(anything()).andRespond(withSuccess("{\"data\":{\"id\":\""+UUID.randomUUID()+"\"}}",MediaType.APPLICATION_JSON));
        assertThatThrownBy(()->gateway.contract(id)).isInstanceOfSatisfying(FinanceException.class,e->assertThat(e.getCode()).isEqualTo("INVALID_SALES_RESPONSE"));
        server.verify();server.reset();
        server.expect(anything()).andRespond(withStatus(org.springframework.http.HttpStatus.CONFLICT)
                .contentType(MediaType.APPLICATION_JSON).body("{\"code\":\"PAYMENT_AMOUNT_DECREASE_NOT_ALLOWED\",\"message\":\"private\"}"));
        assertThatThrownBy(()->gateway.confirmPayment(id,BigDecimal.ONE)).isInstanceOfSatisfying(FinanceException.class,
                e->assertThat(e.getCode()).isEqualTo("PAYMENT_AMOUNT_DECREASE_NOT_ALLOWED"));
    }
    @Test void requiresJwtBeforeAnyNetworkRequest(){
        SecurityContextHolder.clearContext();
        assertThatThrownBy(()->gateway.reservation(UUID.randomUUID())).isInstanceOfSatisfying(FinanceException.class,
                e->assertThat(e.getCode()).isEqualTo("SALES_JWT_REQUIRED"));
    }
}
