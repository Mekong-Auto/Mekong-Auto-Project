package com.mekong.identity.controller;

import com.mekong.identity.dto.AuthenticationResult;
import com.mekong.identity.dto.ChangePasswordRequest;
import com.mekong.identity.dto.LoginRequest;
import com.mekong.identity.dto.PortalType;
import com.mekong.identity.dto.UserSummaryDto;
import com.mekong.identity.service.AuthService;
import com.mekong.identity.service.JwtTokenService;
import com.mekong.identity.service.RefreshTokenService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;
import java.util.Map;

@RestController
public class AuthController {

    private static final String CUSTOMER_COOKIE = "mekong_refresh_customer";
    private static final String INTERNAL_COOKIE = "mekong_refresh_internal";

    private final AuthService authService;
    private final JwtTokenService jwtTokenService;
    private final RefreshTokenService refreshTokenService;

    @Value("${identity.cookie.secure:false}")
    private boolean secureCookie;

    @Value("${identity.cookie.same-site:Lax}")
    private String sameSite;

    public AuthController(
            AuthService authService,
            JwtTokenService jwtTokenService,
            RefreshTokenService refreshTokenService
    ) {
        this.authService = authService;
        this.jwtTokenService = jwtTokenService;
        this.refreshTokenService = refreshTokenService;
    }

    @GetMapping({"/health", "/api/v1/auth/health"})
    public ResponseEntity<Map<String, Object>> health() {
        return ResponseEntity.ok(Map.of("status", "UP", "service", "identity-service"));
    }

    @GetMapping({"/.well-known/jwks.json", "/api/v1/auth/.well-known/jwks.json"})
    public ResponseEntity<Map<String, Object>> jwks() {
        return ResponseEntity.ok(jwtTokenService.getJwkSetJson());
    }

    @PostMapping("/api/v1/auth/customer/login")
    public ResponseEntity<Map<String, Object>> customerLogin(
            @Valid @RequestBody LoginRequest request,
            HttpServletRequest servletRequest
    ) {
        return login(request, PortalType.CUSTOMER, servletRequest);
    }

    @PostMapping("/api/v1/auth/internal/login")
    public ResponseEntity<Map<String, Object>> internalLogin(
            @Valid @RequestBody LoginRequest request,
            HttpServletRequest servletRequest
    ) {
        return login(request, PortalType.INTERNAL, servletRequest);
    }

    @PostMapping("/api/v1/auth/customer/refresh")
    public ResponseEntity<Map<String, Object>> customerRefresh(
            @CookieValue(name = CUSTOMER_COOKIE, required = false) String refreshToken,
            HttpServletRequest servletRequest
    ) {
        return refresh(refreshToken, PortalType.CUSTOMER, servletRequest);
    }

    @PostMapping("/api/v1/auth/internal/refresh")
    public ResponseEntity<Map<String, Object>> internalRefresh(
            @CookieValue(name = INTERNAL_COOKIE, required = false) String refreshToken,
            HttpServletRequest servletRequest
    ) {
        return refresh(refreshToken, PortalType.INTERNAL, servletRequest);
    }

    @GetMapping("/api/v1/auth/me")
    public ResponseEntity<Map<String, Object>> me(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization
    ) {
        UserSummaryDto user = authService.getCurrentUser(authorization);
        return ResponseEntity.ok(Map.of("data", user));
    }

    @PostMapping("/api/v1/auth/customer/logout")
    public ResponseEntity<Map<String, Object>> customerLogout(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @CookieValue(name = CUSTOMER_COOKIE, required = false) String refreshToken,
            HttpServletRequest servletRequest
    ) {
        return logout(authorization, refreshToken, PortalType.CUSTOMER, servletRequest);
    }

    @PostMapping("/api/v1/auth/internal/logout")
    public ResponseEntity<Map<String, Object>> internalLogout(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @CookieValue(name = INTERNAL_COOKIE, required = false) String refreshToken,
            HttpServletRequest servletRequest
    ) {
        return logout(authorization, refreshToken, PortalType.INTERNAL, servletRequest);
    }

    @PostMapping("/api/v1/auth/customer/change-password")
    public ResponseEntity<Map<String, Object>> customerChangePassword(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @Valid @RequestBody ChangePasswordRequest request,
            HttpServletRequest servletRequest
    ) {
        return changePassword(authorization, request, PortalType.CUSTOMER, servletRequest);
    }

    @PostMapping("/api/v1/auth/internal/change-password")
    public ResponseEntity<Map<String, Object>> internalChangePassword(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @Valid @RequestBody ChangePasswordRequest request,
            HttpServletRequest servletRequest
    ) {
        return changePassword(authorization, request, PortalType.INTERNAL, servletRequest);
    }

    private ResponseEntity<Map<String, Object>> login(
            LoginRequest request,
            PortalType portalType,
            HttpServletRequest servletRequest
    ) {
        AuthenticationResult result = authService.login(
                request,
                portalType,
                clientIp(servletRequest),
                servletRequest.getHeader(HttpHeaders.USER_AGENT)
        );
        return authResponse(result, "Đăng nhập thành công");
    }

    private ResponseEntity<Map<String, Object>> refresh(
            String refreshToken,
            PortalType portalType,
            HttpServletRequest servletRequest
    ) {
        AuthenticationResult result = authService.refresh(
                refreshToken,
                portalType,
                clientIp(servletRequest),
                servletRequest.getHeader(HttpHeaders.USER_AGENT)
        );
        return authResponse(result, "Làm mới phiên thành công");
    }

    private ResponseEntity<Map<String, Object>> logout(
            String authorization,
            String refreshToken,
            PortalType portalType,
            HttpServletRequest servletRequest
    ) {
        authService.logout(authorization, refreshToken, portalType, clientIp(servletRequest));
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, clearCookie(portalType).toString())
                .body(Map.of("message", "Đăng xuất thành công"));
    }

    private ResponseEntity<Map<String, Object>> changePassword(
            String authorization,
            ChangePasswordRequest request,
            PortalType portalType,
            HttpServletRequest servletRequest
    ) {
        authService.changePassword(authorization, request, portalType, clientIp(servletRequest));
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, clearCookie(portalType).toString())
                .body(Map.of("message", "Đổi mật khẩu thành công. Vui lòng đăng nhập lại."));
    }

    private ResponseEntity<Map<String, Object>> authResponse(AuthenticationResult result, String message) {
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, refreshCookie(result).toString())
                .body(Map.of("data", result.response(), "message", message));
    }

    private ResponseCookie refreshCookie(AuthenticationResult result) {
        return ResponseCookie.from(cookieName(result.portalType()), result.refreshToken())
                .httpOnly(true)
                .secure(secureCookie)
                .sameSite(sameSite)
                .path(cookiePath(result.portalType()))
                .maxAge(Duration.ofSeconds(refreshTokenService.getRefreshTokenTtlSeconds()))
                .build();
    }

    private ResponseCookie clearCookie(PortalType portalType) {
        return ResponseCookie.from(cookieName(portalType), "")
                .httpOnly(true)
                .secure(secureCookie)
                .sameSite(sameSite)
                .path(cookiePath(portalType))
                .maxAge(Duration.ZERO)
                .build();
    }

    private String cookieName(PortalType portalType) {
        return portalType == PortalType.CUSTOMER ? CUSTOMER_COOKIE : INTERNAL_COOKIE;
    }

    private String cookiePath(PortalType portalType) {
        return "/api/v1/auth/" + portalType.pathSegment();
    }

    private String clientIp(HttpServletRequest request) {
        String forwardedFor = request.getHeader("X-Forwarded-For");
        if (forwardedFor != null && !forwardedFor.isBlank()) {
            String firstHop = forwardedFor.split(",", 2)[0].trim();
            return firstHop.length() <= 45 ? firstHop : null;
        }
        String remoteAddress = request.getRemoteAddr();
        return remoteAddress != null && remoteAddress.length() <= 45 ? remoteAddress : null;
    }
}
