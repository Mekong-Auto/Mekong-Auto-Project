package com.mekong.sales.client;

import com.mekong.sales.exception.RegistrationExpenseException;
import java.io.IOException;
import java.net.HttpURLConnection;
import java.time.Duration;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

@Component
public class RestRegistrationExpenseFinanceClient implements RegistrationExpenseFinanceClient {
    private final RestClient client;
    private final boolean configured;

    public RestRegistrationExpenseFinanceClient(
            RestClient.Builder builder,
            @Value("${sales.finance.base-url:}") String baseUrl,
            @Value("${sales.finance.connect-timeout-ms:2000}") long connectTimeoutMs,
            @Value("${sales.finance.read-timeout-ms:5000}") long readTimeoutMs) {
        if (baseUrl == null || baseUrl.isBlank()) {
            this.client = null;
            this.configured = false;
            return;
        }
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory() {
            @Override
            protected void prepareConnection(HttpURLConnection connection, String httpMethod) throws IOException {
                super.prepareConnection(connection, httpMethod);
                connection.setInstanceFollowRedirects(false);
            }
        };
        factory.setConnectTimeout(Duration.ofMillis(connectTimeoutMs));
        factory.setReadTimeout(Duration.ofMillis(readTimeoutMs));
        this.client = builder.baseUrl(baseUrl.trim()).requestFactory(factory).build();
        this.configured = true;
    }

    @Override
    public LedgerTotals fetchLedgerTotals(UUID registrationExpenseId) {
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("Finance HTTP call must run outside Sales DB transactions");
        }
        if (!configured || client == null) {
            throw new RegistrationExpenseException(503, "FINANCE_UNAVAILABLE");
        }
        String token = currentBearerToken();
        if (token == null || token.isBlank()) {
            throw new RegistrationExpenseException(401, "FINANCE_JWT_REQUIRED");
        }
        try {
            LedgerTotals result = client.get()
                    .uri("/api/v1/finance/registration-expenses/{id}/ledger-totals", registrationExpenseId)
                    .headers(h -> h.setBearerAuth(token))
                    .retrieve()
                    .body(LedgerTotals.class);
            if (result == null || !registrationExpenseId.equals(result.registrationExpenseId())) {
                throw new RegistrationExpenseException(502, "INVALID_FINANCE_RESPONSE");
            }
            return result;
        } catch (RestClientResponseException ex) {
            int status = ex.getStatusCode().is4xxClientError() ? ex.getStatusCode().value() : 503;
            throw new RegistrationExpenseException(status, "FINANCE_SYNC_FAILED");
        } catch (RestClientException ex) {
            throw new RegistrationExpenseException(503, "FINANCE_UNAVAILABLE");
        }
    }

    private static String currentBearerToken() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth instanceof JwtAuthenticationToken jwtAuth && jwtAuth.getToken() != null) {
            return jwtAuth.getToken().getTokenValue();
        }
        return null;
    }
}
