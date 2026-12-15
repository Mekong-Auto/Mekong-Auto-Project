package com.mekong.finance.client;

import com.mekong.finance.exception.FinanceException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;

/**
 * Helper thực thi HTTP GET read-only sang service nguồn và chuẩn hóa lỗi/fingerprint.
 */
final class SourceHttpSupport {

    private static final Logger log = LoggerFactory.getLogger(SourceHttpSupport.class);

    private SourceHttpSupport() {
    }

    static <T> T getJson(
            RestClient restClient,
            String sourceLabel,
            String uriTemplate,
            Class<T> responseType,
            Object... uriVariables) {
        try {
            RestClient.RequestHeadersSpec<?> spec = restClient.get().uri(uriTemplate, uriVariables);
            CallerBearerTokenResolver.resolveCurrentBearerToken()
                    .ifPresent(token -> spec.header(HttpHeaders.AUTHORIZATION, "Bearer " + token));
            T body = spec.retrieve().body(responseType);
            if (body == null) {
                throw new FinanceException(HttpStatus.BAD_GATEWAY, "INVALID_SOURCE_RESPONSE",
                        "Hệ thống nguồn " + sourceLabel + " trả về phản hồi rỗng.");
            }
            return body;
        } catch (FinanceException ex) {
            throw ex;
        } catch (RestClientResponseException ex) {
            throw mapHttpStatus(sourceLabel, ex.getStatusCode());
        } catch (ResourceAccessException ex) {
            log.warn("Timeout or network error calling {} source: {}", sourceLabel, ex.getClass().getSimpleName());
            throw new FinanceException(HttpStatus.SERVICE_UNAVAILABLE, "SOURCE_UNAVAILABLE",
                    "Hệ thống nguồn " + sourceLabel + " tạm thời không khả dụng hoặc quá thời gian chờ.");
        } catch (RestClientException ex) {
            log.warn("Invalid response from {} source: {}", sourceLabel, ex.getClass().getSimpleName());
            throw new FinanceException(HttpStatus.BAD_GATEWAY, "INVALID_SOURCE_RESPONSE",
                    "Phản hồi từ hệ thống nguồn " + sourceLabel + " không đúng định dạng.");
        }
    }

    private static FinanceException mapHttpStatus(String sourceLabel, HttpStatusCode statusCode) {
        int code = statusCode.value();
        if (code == HttpStatus.UNAUTHORIZED.value()) {
            return new FinanceException(HttpStatus.UNAUTHORIZED, "UPSTREAM_UNAUTHORIZED",
                    "Chứng thực không hợp lệ hoặc thiếu token khi đọc nguồn " + sourceLabel + ".");
        }
        if (code == HttpStatus.FORBIDDEN.value()) {
            return new FinanceException(HttpStatus.FORBIDDEN, "UPSTREAM_FORBIDDEN",
                    "Tài khoản hiện tại không có quyền đọc dữ liệu từ nguồn " + sourceLabel + ".");
        }
        if (code == HttpStatus.NOT_FOUND.value()) {
            return new FinanceException(HttpStatus.NOT_FOUND, "SOURCE_NOT_FOUND",
                    "Không tìm thấy chứng từ trên hệ thống nguồn " + sourceLabel + ".");
        }
        if (statusCode.is5xxServerError()) {
            return new FinanceException(HttpStatus.SERVICE_UNAVAILABLE, "SOURCE_UNAVAILABLE",
                    "Hệ thống nguồn " + sourceLabel + " đang gặp sự cố (HTTP " + code + ").");
        }
        return new FinanceException(HttpStatus.BAD_GATEWAY, "INVALID_SOURCE_RESPONSE",
                "Hệ thống nguồn " + sourceLabel + " trả về mã lỗi không mong đợi (HTTP " + code + ").");
    }

    static String sha256Hex(String input) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(input.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 algorithm unavailable", ex);
        }
    }
}
