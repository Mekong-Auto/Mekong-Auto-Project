package com.mekong.workshop.websocket;

import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;

/**
 * Cấu hình Spring WebSocket + STOMP phục vụ cập nhật realtime:
 * - Điều phối 25 khoang bảo dưỡng & Bảng Kanban của Quản đốc xưởng (FOREMAN_QC)
 * - Cập nhật trạng thái sửa chữa cho Cố vấn dịch vụ (SERVICE_ADVISOR) và Kỹ thuật viên (TECHNICIAN)
 * - Đồng bộ tức thời lên Customer Portal cho Khách hàng theo dõi tiến độ xe
 */
@Configuration
@EnableWebSocketMessageBroker
public class WorkshopWebSocketConfig implements WebSocketMessageBrokerConfigurer {

    @Override
    public void configureMessageBroker(MessageBrokerRegistry config) {
        config.enableSimpleBroker("/topic", "/queue");
        config.setApplicationDestinationPrefixes("/app");
    }

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        registry.addEndpoint("/ws/service-progress")
                .setAllowedOriginPatterns("*");
        registry.addEndpoint("/ws/service-progress")
                .setAllowedOriginPatterns("*")
                .withSockJS();
        registry.addEndpoint("/ws-workshop")
                .setAllowedOriginPatterns("*")
                .withSockJS();
    }
}

