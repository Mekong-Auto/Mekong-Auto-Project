package com.mekong.finance.client;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.finance.exception.FinanceException;
import com.mekong.finance.sales.SalesGateway;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Component
public class RestSalesGateway implements SalesGateway {
    private final RestClient client;
    private final ObjectMapper json;
    public RestSalesGateway(@Qualifier("salesFinanceRestClient") RestClient client, ObjectMapper json) {
        this.client = client; this.json = json;
    }

    @Override public Reservation reservation(UUID id) {
        Reservation value = call("GET", "/api/v1/sales/vin-reservations/{id}", id, null,
                new ParameterizedTypeReference<Envelope<Reservation>>() { });
        if (!id.equals(value.id())) throw invalid();
        return value;
    }
    @Override public Contract contract(UUID id) {
        Contract value = call("GET", "/api/v1/sales/contracts/{id}", id, null,
                new ParameterizedTypeReference<Envelope<Contract>>() { });
        if (!id.equals(value.id())) throw invalid();
        return value;
    }
    @Override public void confirmDeposit(UUID id, UUID transactionId) {
        Reservation value = call("POST", "/api/v1/sales/vin-reservations/{id}/confirm-deposit", id,
                Map.of("depositId", transactionId), new ParameterizedTypeReference<Envelope<Reservation>>() { });
        if (!id.equals(value.id()) || !transactionId.equals(value.depositId()) || !"LOCKED".equals(value.status())) throw invalid();
    }
    @Override public void confirmPayment(UUID id, BigDecimal amount) {
        Contract value = call("POST", "/api/v1/sales/contracts/{id}/confirm-payment", id,
                Map.of("confirmedPaidAmount", amount), new ParameterizedTypeReference<Envelope<Contract>>() { });
        if (!id.equals(value.id()) || value.paidAmount() == null || amount.compareTo(value.paidAmount()) != 0) throw invalid();
    }

    @Override
    public StaffRevenueSources staffRevenueSources(
            OffsetDateTime from,
            OffsetDateTime to,
            Set<UUID> contractIds,
            Set<UUID> reservationIds) {
        return staffRevenueSources(from, to, null, contractIds, reservationIds);
    }

    @Override
    public StaffRevenueSources staffRevenueSources(
            OffsetDateTime from,
            OffsetDateTime to,
            UUID staffId,
            Set<UUID> contractIds,
            Set<UUID> reservationIds) {
        Map<String, Object> body = new HashMap<>();
        body.put("from", from);
        body.put("to", to);
        if (staffId != null) {
            body.put("staffId", staffId);
        }
        body.put("contractIds", contractIds == null ? Set.of() : contractIds);
        body.put("reservationIds", reservationIds == null ? Set.of() : reservationIds);
        return call("POST", "/api/v1/sales/reports/staff-revenue-sources", null, body,
                new ParameterizedTypeReference<Envelope<StaffRevenueSources>>() { });
    }

    @Override
    public RegistrationExpenseSummary registrationExpense(UUID registrationExpenseId) {
        RegistrationExpenseSummary value = call("GET", "/api/v1/sales/registration-expenses/{id}",
                registrationExpenseId, null,
                new ParameterizedTypeReference<Envelope<RegistrationExpenseSummary>>() { });
        if (!registrationExpenseId.equals(value.id())) throw invalid();
        return value;
    }

    @Override
    public RegistrationExpenseSummary syncRegistrationExpenseTotals(UUID registrationExpenseId) {
        RegistrationExpenseSummary value = call("POST", "/api/v1/sales/registration-expenses/{id}/sync-totals",
                registrationExpenseId, Map.of(),
                new ParameterizedTypeReference<Envelope<RegistrationExpenseSummary>>() { });
        if (!registrationExpenseId.equals(value.id())) throw invalid();
        return value;
    }

    private <T> T call(String method, String path, UUID id, Object body, ParameterizedTypeReference<Envelope<T>> type) {
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("Sales HTTP must run outside Finance database transactions");
        }
        String token = CallerBearerTokenResolver.resolveCurrentBearerToken().orElseThrow(() ->
                new FinanceException(HttpStatus.UNAUTHORIZED, "SALES_JWT_REQUIRED", "Cần JWT Cashier để gọi Sales."));
        try {
            RestClient.RequestHeadersSpec<?> request = body == null
                    ? client.get().uri(path, id)
                    : (id == null
                            ? client.post().uri(path).contentType(MediaType.APPLICATION_JSON).body(body)
                            : client.post().uri(path, id).contentType(MediaType.APPLICATION_JSON).body(body));
            Envelope<T> result = request.headers(h -> h.setBearerAuth(token)).retrieve().body(type);
            if (result == null || result.data() == null) throw invalid();
            return result.data();
        } catch (RestClientResponseException ex) {
            String code = "SALES_HTTP_" + ex.getStatusCode().value();
            try {
                String supplied = json.readTree(ex.getResponseBodyAsByteArray()).path("code").asText("");
                if (supplied.matches("[A-Z][A-Z0-9_]{0,69}")) code = supplied;
            } catch (Exception ignored) { }
            HttpStatus status = ex.getStatusCode().is4xxClientError()
                    ? HttpStatus.resolve(ex.getStatusCode().value()) : HttpStatus.SERVICE_UNAVAILABLE;
            if (status == null) status = HttpStatus.BAD_GATEWAY;
            throw new FinanceException(status, code, "Sales chưa xác nhận được giao dịch; kiểm tra mã lỗi và gửi lại khi phù hợp.");
        } catch (RestClientException ex) {
            throw new FinanceException(HttpStatus.SERVICE_UNAVAILABLE, "SALES_UNAVAILABLE", "Không kết nối được Sales hoặc phản hồi không hợp lệ.");
        }
    }
    private FinanceException invalid() {
        return new FinanceException(HttpStatus.BAD_GATEWAY, "INVALID_SALES_RESPONSE", "Phản hồi Sales không khớp hồ sơ/giao dịch yêu cầu.");
    }
    @com.fasterxml.jackson.annotation.JsonIgnoreProperties(ignoreUnknown = true)
    private record Envelope<T>(T data) { }
}
