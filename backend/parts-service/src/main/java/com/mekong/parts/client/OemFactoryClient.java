package com.mekong.parts.client;

import com.mekong.parts.dto.oem.OemPartsOrderResponseDTO;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.util.Map;

/**
 * HTTP Client giao tiếp với Cổng dịch vụ nhà máy OEM (Mockoon OEM Mock).
 */
@Component
public class OemFactoryClient {

    private static final Logger log = LoggerFactory.getLogger(OemFactoryClient.class);

    private final RestClient restClient;
    private final String oemBaseUrl;

    public OemFactoryClient(@Value("${oem.factory.url:http://localhost:3001}") String oemBaseUrl,
                            RestClient.Builder restClientBuilder) {
        this.oemBaseUrl = oemBaseUrl;
        this.restClient = restClientBuilder
                .baseUrl(oemBaseUrl)
                .build();
    }

    /**
     * Gửi đơn đặt hàng phụ tùng sang cổng Hãng xe OEM.
     * Thiết kế an toàn: không ném ngoại lệ làm gián đoạn transaction nội bộ nếu OEM mock không phản hồi.
     */
    public OemPartsOrderResponseDTO placeOrder(Object orderPayload) {
        try {
            log.info("Gửi đơn đặt hàng phụ tùng sang OEM: {}/api/v1/oem/parts-orders", oemBaseUrl);
            return restClient.post()
                    .uri("/api/v1/oem/parts-orders")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(orderPayload != null ? orderPayload : Map.of())
                    .retrieve()
                    .body(OemPartsOrderResponseDTO.class);
        } catch (Exception ex) {
            log.warn("Không thể kết nối hoặc nhận phản hồi từ OEM Factory API ({}): {}", oemBaseUrl, ex.getMessage());
            return null;
        }
    }
}
