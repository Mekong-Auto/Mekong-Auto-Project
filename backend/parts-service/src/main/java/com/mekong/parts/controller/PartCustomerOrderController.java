package com.mekong.parts.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mekong.parts.common.response.ApiResponse;
import com.mekong.parts.dto.customerorder.CancelCustomerPartOrderRequestDTO;
import com.mekong.parts.dto.customerorder.CreateCustomerPartOrderRequestDTO;
import com.mekong.parts.dto.customerorder.CustomerPartOrderResponseDTO;
import com.mekong.parts.dto.customerorder.CustomerPartOrderStatus;
import com.mekong.parts.dto.customerorder.CustomerPartOrderType;
import com.mekong.parts.dto.customerorder.UpdateCustomerPartOrderRequestDTO;
import com.mekong.parts.service.PartCustomerOrderService;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/parts/customer-orders")
public class PartCustomerOrderController {

    private final PartCustomerOrderService customerOrderService;
    private final ObjectMapper objectMapper;

    public PartCustomerOrderController(PartCustomerOrderService customerOrderService, ObjectMapper objectMapper) {
        this.customerOrderService = customerOrderService;
        this.objectMapper = objectMapper;
    }

    @PostMapping
    public ResponseEntity<ApiResponse<CustomerPartOrderResponseDTO>> createOrder(
            @Valid @RequestBody CreateCustomerPartOrderRequestDTO request,
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorizationHeader,
            @RequestHeader(value = "X-Customer-Id", required = false) UUID headerCustomerId,
            Authentication authentication) {
        UUID customerId = resolveCustomerId(authentication, authorizationHeader, headerCustomerId, request.getCustomerId());
        CustomerPartOrderResponseDTO created = customerOrderService.createOrder(customerId, request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Đặt phụ tùng thành công", created));
    }

    @GetMapping("/mine")
    public ResponseEntity<ApiResponse<List<CustomerPartOrderResponseDTO>>> listMyOrders(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorizationHeader,
            @RequestHeader(value = "X-Customer-Id", required = false) UUID headerCustomerId,
            @RequestParam(name = "customerId", required = false) UUID paramCustomerId,
            Authentication authentication) {
        UUID customerId = resolveCustomerId(authentication, authorizationHeader, headerCustomerId, paramCustomerId);
        return ResponseEntity.ok(ApiResponse.ok(customerOrderService.listMyOrders(customerId)));
    }

    @PatchMapping("/{orderId}")
    public ResponseEntity<ApiResponse<CustomerPartOrderResponseDTO>> updateOrder(
            @PathVariable("orderId") UUID orderId,
            @Valid @RequestBody UpdateCustomerPartOrderRequestDTO request,
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorizationHeader,
            @RequestHeader(value = "X-Customer-Id", required = false) UUID headerCustomerId,
            @RequestParam(name = "customerId", required = false) UUID paramCustomerId,
            Authentication authentication) {
        UUID customerId = resolveCustomerId(authentication, authorizationHeader, headerCustomerId, paramCustomerId);
        CustomerPartOrderResponseDTO updated = customerOrderService.updateOrder(customerId, orderId, request);
        return ResponseEntity.ok(ApiResponse.ok("Cập nhật lịch hẹn phụ tùng thành công", updated));
    }

    @PatchMapping("/{orderId}/cancel")
    public ResponseEntity<ApiResponse<CustomerPartOrderResponseDTO>> cancelOrder(
            @PathVariable("orderId") UUID orderId,
            @Valid @RequestBody(required = false) CancelCustomerPartOrderRequestDTO request,
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorizationHeader,
            @RequestHeader(value = "X-Customer-Id", required = false) UUID headerCustomerId,
            @RequestParam(name = "customerId", required = false) UUID paramCustomerId,
            Authentication authentication) {
        UUID customerId = resolveCustomerId(authentication, authorizationHeader, headerCustomerId, paramCustomerId);
        CustomerPartOrderResponseDTO cancelled = customerOrderService.cancelOrder(customerId, orderId, request);
        return ResponseEntity.ok(ApiResponse.ok("Đã huỷ lịch hẹn phụ tùng", cancelled));
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<CustomerPartOrderResponseDTO>>> listAllOrders(
            @RequestParam(name = "status", required = false) CustomerPartOrderStatus status,
            @RequestParam(name = "orderType", required = false) CustomerPartOrderType orderType,
            @RequestParam(name = "keyword", required = false) String keyword) {
        return ResponseEntity.ok(ApiResponse.ok(customerOrderService.listAllOrders(status, orderType, keyword)));
    }

    @PatchMapping("/{orderId}/confirm")
    public ResponseEntity<ApiResponse<CustomerPartOrderResponseDTO>> confirmOrder(
            @PathVariable("orderId") UUID orderId) {
        return ResponseEntity.ok(
                ApiResponse.ok("Đã xác nhận lịch hẹn lắp đặt phụ tùng", customerOrderService.confirmOrder(orderId)));
    }

    @PatchMapping("/{orderId}/complete")
    public ResponseEntity<ApiResponse<CustomerPartOrderResponseDTO>> completeOrder(
            @PathVariable("orderId") UUID orderId) {
        return ResponseEntity.ok(
                ApiResponse.ok("Đã hoàn tất đơn / lịch hẹn phụ tùng", customerOrderService.completeOrder(orderId)));
    }

    @PatchMapping("/{orderId}/staff-cancel")
    public ResponseEntity<ApiResponse<CustomerPartOrderResponseDTO>> staffCancelOrder(
            @PathVariable("orderId") UUID orderId,
            @Valid @RequestBody(required = false) CancelCustomerPartOrderRequestDTO request) {
        return ResponseEntity.ok(
                ApiResponse.ok("Đã huỷ lịch hẹn phụ tùng", customerOrderService.staffCancelOrder(orderId, request)));
    }

    private UUID resolveCustomerId(
            Authentication authentication,
            String authorizationHeader,
            UUID headerCustomerId,
            UUID fallbackCustomerId) {
        if (authentication instanceof JwtAuthenticationToken jwtAuth) {
            String subject = jwtAuth.getToken().getSubject();
            if (subject != null && !subject.isBlank()) {
                return UUID.fromString(subject);
            }
        }
        UUID bearerSubject = extractSubjectFromBearer(authorizationHeader);
        if (bearerSubject != null) {
            return bearerSubject;
        }
        if (headerCustomerId != null) {
            return headerCustomerId;
        }
        if (fallbackCustomerId != null) {
            return fallbackCustomerId;
        }
        throw new IllegalArgumentException("Vui lòng đăng nhập tài khoản khách hàng để thực hiện thao tác này.");
    }

    private UUID extractSubjectFromBearer(String authorizationHeader) {
        if (authorizationHeader == null || !authorizationHeader.startsWith("Bearer ")) {
            return null;
        }
        String token = authorizationHeader.substring("Bearer ".length()).trim();
        String[] parts = token.split("\\.");
        if (parts.length < 2) {
            return null;
        }
        try {
            byte[] decoded = Base64.getUrlDecoder().decode(parts[1]);
            JsonNode payload = objectMapper.readTree(new String(decoded, StandardCharsets.UTF_8));
            String sub = payload.path("sub").asText("");
            return sub.isBlank() ? null : UUID.fromString(sub);
        } catch (Exception ignored) {
            return null;
        }
    }
}
