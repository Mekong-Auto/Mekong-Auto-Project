package com.mekong.workshop.service;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.workshop.exception.BusinessException;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.context.request.RequestAttributes;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.UUID;

@Component
@ConditionalOnProperty(name = "workshop.finance.enabled", havingValue = "true")
public class RestFinancePaymentVerifier implements FinancePaymentVerifier {

    private static final String SOURCE_TYPE = "SERVICE_REPAIR";
    private static final String PAYMENT_STATUS_PATH = "/api/v1/finance/invoices/by-source/payment-status";

    private final RestClient restClient;
    private final ObjectMapper objectMapper;

    public RestFinancePaymentVerifier(
            @Qualifier("workshopFinanceRestClient") RestClient restClient,
            ObjectMapper objectMapper) {
        this.restClient = restClient;
        this.objectMapper = objectMapper;
    }

    @Override
    public void requirePaid(String invoiceNumber, UUID jobCardId, BigDecimal expectedAmount) {
        if (jobCardId == null) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "INVALID_JOB_CARD_ID",
                    "Mã phiếu sửa chữa là bắt buộc để xác minh thanh toán.");
        }

        FinancePaymentStatusResponse status = fetchPaymentStatus(jobCardId);
        if (status.sourceId() != null && !jobCardId.equals(status.sourceId())) {
            throw new BusinessException(HttpStatus.CONFLICT, "PAYMENT_SOURCE_MISMATCH",
                    "Hóa đơn trả về từ Finance không khớp phiếu sửa chữa.");
        }
        if (!Boolean.TRUE.equals(status.isCleared())) {
            throw new BusinessException(HttpStatus.CONFLICT, "PAYMENT_NOT_CONFIRMED",
                    "Hóa đơn dịch vụ chưa được xác nhận thanh toán đủ bên Finance.");
        }
        if (expectedAmount != null) {
            BigDecimal expected = expectedAmount.setScale(2, RoundingMode.HALF_UP);
            BigDecimal finalAmount = status.finalAmount() == null
                    ? null : status.finalAmount().setScale(2, RoundingMode.HALF_UP);
            if (finalAmount == null || finalAmount.compareTo(expected) != 0) {
                throw new BusinessException(HttpStatus.CONFLICT, "PAYMENT_AMOUNT_MISMATCH",
                        "Số tiền hóa đơn bên Finance không khớp quyết toán của xưởng.");
            }
            if (status.paidAmount() != null
                    && status.paidAmount().setScale(2, RoundingMode.HALF_UP).compareTo(expected) < 0) {
                throw new BusinessException(HttpStatus.CONFLICT, "PAYMENT_AMOUNT_MISMATCH",
                        "Số tiền đã thanh toán bên Finance nhỏ hơn tổng quyết toán của xưởng.");
            }
        }
    }

    private FinancePaymentStatusResponse fetchPaymentStatus(UUID jobCardId) {
        try {
            RestClient.RequestHeadersSpec<?> request = restClient.get()
                    .uri(uriBuilder -> uriBuilder
                            .path(PAYMENT_STATUS_PATH)
                            .queryParam("sourceType", SOURCE_TYPE)
                            .queryParam("sourceId", jobCardId)
                            .build());
            addAuthorization(request);
            JsonNode root = request.retrieve().body(JsonNode.class);
            if (root == null || root.isNull() || !root.isObject()) {
                throw unavailable("Phản hồi trạng thái thanh toán từ Finance không hợp lệ.");
            }
            JsonNode payload = root.has("data") && root.path("data").isObject()
                    ? root.path("data") : root;
            FinancePaymentStatusResponse response =
                    objectMapper.treeToValue(payload, FinancePaymentStatusResponse.class);
            if (response == null) {
                throw unavailable("Phản hồi trạng thái thanh toán từ Finance không hợp lệ.");
            }
            return response;
        } catch (RestClientResponseException exception) {
            if (exception.getStatusCode().value() == HttpStatus.NOT_FOUND.value()) {
                throw new BusinessException(HttpStatus.CONFLICT, "PAYMENT_NOT_CONFIRMED",
                        "Chưa tìm thấy hóa đơn thanh toán bên Finance cho phiếu sửa chữa này.");
            }
            throw unavailable("Không thể xác minh trạng thái thanh toán từ Finance.");
        } catch (ResourceAccessException exception) {
            throw unavailable("Hết thời gian chờ hoặc không thể kết nối Finance để xác minh thanh toán.");
        } catch (JsonProcessingException | RestClientException exception) {
            throw unavailable("Phản hồi trạng thái thanh toán từ Finance không hợp lệ.");
        }
    }

    private void addAuthorization(RestClient.RequestHeadersSpec<?> request) {
        RequestAttributes attributes = RequestContextHolder.getRequestAttributes();
        if (!(attributes instanceof ServletRequestAttributes servletAttributes)) {
            return;
        }
        String authorization = servletAttributes.getRequest().getHeader(HttpHeaders.AUTHORIZATION);
        if (StringUtils.hasText(authorization)) {
            request.header(HttpHeaders.AUTHORIZATION, authorization);
        }
    }

    private BusinessException unavailable(String message) {
        return new BusinessException(HttpStatus.SERVICE_UNAVAILABLE,
                "FINANCE_PAYMENT_VERIFICATION_UNAVAILABLE", message);
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record FinancePaymentStatusResponse(
            UUID invoiceId,
            String invoiceNumber,
            String sourceType,
            UUID sourceId,
            String status,
            Boolean isCleared,
            BigDecimal finalAmount,
            BigDecimal paidAmount,
            BigDecimal remainingAmount
    ) {
    }
}
